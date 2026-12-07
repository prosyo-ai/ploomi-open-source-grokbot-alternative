import type { PrismaClient } from "../database/client.js";
import { Prisma } from "../database/client.js";

export type ConnectorDirectoryListingRow = Prisma.ConnectorDirectoryListingCreateManyInput;
export type ConnectorDirectoryEntryRow = Prisma.ConnectorDirectoryEntryCreateManyInput;
export type ConnectorDirectorySourceRow = Prisma.ConnectorDirectorySourceCreateInput;

const WRITE_CHUNK = 1_000;
/** Rewriting every listing and entry takes a while; readers keep seeing the old ones meanwhile. */
const REPLACE_TIMEOUT_MS = 10 * 60_000;
/** Ways to connect one entry that a page shows, most important first. */
const METHODS_PER_ENTRY = 6;

/**
 * Replaces the whole directory with a freshly merged one in one transaction, records how each
 * source's sync went, forgets sources no longer synced and logos no entry shows.
 */
export async function replaceConnectorDirectory(
  prisma: PrismaClient,
  input: {
    listings: ConnectorDirectoryListingRow[];
    entries: ConnectorDirectoryEntryRow[];
    sources: ConnectorDirectorySourceRow[];
  },
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.connectorDirectoryListing.deleteMany({});
      await tx.connectorDirectoryEntry.deleteMany({});
      for (let at = 0; at < input.listings.length; at += WRITE_CHUNK) {
        await tx.connectorDirectoryListing.createMany({
          data: input.listings.slice(at, at + WRITE_CHUNK),
        });
      }
      for (let at = 0; at < input.entries.length; at += WRITE_CHUNK) {
        await tx.connectorDirectoryEntry.createMany({
          data: input.entries.slice(at, at + WRITE_CHUNK),
        });
      }
      for (const source of input.sources) {
        await tx.connectorDirectorySource.upsert({
          where: { id: source.id },
          create: source,
          update: source,
        });
      }
      await tx.connectorDirectorySource.deleteMany({
        where: { id: { notIn: input.sources.map(({ id }) => id) } },
      });
      await tx.$executeRaw`DELETE FROM "connector_directory_logos" l WHERE NOT EXISTS (
        SELECT 1 FROM "connector_directory_entries" e WHERE e."logoUrl" = l."url")`;
    },
    { timeout: REPLACE_TIMEOUT_MS, maxWait: 30_000 },
  );
}

export function readConnectorDirectorySources(prisma: PrismaClient) {
  return prisma.connectorDirectorySource.findMany({ orderBy: { id: "asc" } });
}

export function readConnectorDirectoryListings(prisma: PrismaClient) {
  return prisma.connectorDirectoryListing.findMany();
}

type SearchRow = {
  id: string;
  name: string;
  description: string;
  website: string | null;
  categories: string[];
  logo: string | null;
};

/** Words become prefix terms, so "goo dri" finds Google Drive; anything else in the query is dropped. */
function prefixQuery(query: string): string | null {
  const words =
    query
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.slice(0, 8) ?? [];
  return words.length ? words.map((word) => `${word}:*`).join(" & ") : null;
}

function likeEscaped(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * One page of directory entries matching a search, best matches first: an exact name, then names
 * that start with the query, then the most useful entries. An entry only hidden sources list is
 * left out, and so are its listings from them.
 */
export async function searchConnectorDirectory(
  prisma: PrismaClient,
  input: {
    query: string;
    category?: string;
    offset: number;
    limit: number;
    /** Sources whose listings must not show, such as a provider that is not set up. */
    hiddenSources: string[];
    /** Counts per category as well, for the first page. */
    withCategories: boolean;
  },
) {
  const query = input.query.trim().toLowerCase();
  const tsQuery = prefixQuery(query);
  const matches: Prisma.Sql[] = [Prisma.sql`NOT (e."sources" <@ ${input.hiddenSources}::text[])`];
  if (query) {
    // Each half can use its own index or a cheap scan; an OR of the two would compute every row's
    // search vector.
    const contains = Prisma.sql`SELECT "id" FROM "connector_directory_entries"
      WHERE lower("name") LIKE ${`%${likeEscaped(query)}%`}`;
    matches.push(
      tsQuery
        ? Prisma.sql`e."id" IN (SELECT "id" FROM "connector_directory_entries"
            WHERE to_tsvector('simple', "name" || ' ' || "description") @@ to_tsquery('simple', ${tsQuery})
            UNION ${contains})`
        : Prisma.sql`e."id" IN (${contains})`,
    );
  }
  const filtered = input.category
    ? [...matches, Prisma.sql`${input.category} = ANY(e."categories")`]
    : matches;
  const order = query
    ? Prisma.sql`lower(e."name") = ${query} DESC, lower(e."name") LIKE ${`${likeEscaped(query)}%`} DESC,
        e."rank" DESC, e."name", e."id"`
    : Prisma.sql`e."rank" DESC, e."name", e."id"`;
  const [rows, total] = await Promise.all([
    prisma.$queryRaw<SearchRow[]>`
      SELECT e."id", e."name", e."description", e."website", e."categories", l."image" AS "logo"
      FROM "connector_directory_entries" e
      LEFT JOIN "connector_directory_logos" l ON l."url" = e."logoUrl"
      WHERE ${Prisma.join(filtered, " AND ")}
      ORDER BY ${order}
      LIMIT ${input.limit} OFFSET ${input.offset}`,
    countMatches(prisma, filtered),
  ]);
  const categories = input.withCategories
    ? await prisma.$queryRaw<Array<{ id: string; count: number }>>`
        SELECT c AS "id", count(*)::int AS "count"
        FROM "connector_directory_entries" e, unnest(e."categories") c
        WHERE ${Prisma.join(matches, " AND ")}
        GROUP BY c ORDER BY count(*) DESC, c`
    : [];
  const listings = rows.length
    ? await prisma.connectorDirectoryListing.findMany({
        where: {
          entryId: { in: rows.map(({ id }) => id) },
          sourceId: { notIn: input.hiddenSources },
        },
        orderBy: [{ kind: "asc" }, { sourceId: "asc" }, { externalId: "asc" }],
      })
    : [];
  return {
    total,
    categories,
    entries: rows.map((entry) => ({
      ...entry,
      listings: listings.filter(({ entryId }) => entryId === entry.id).slice(0, METHODS_PER_ENTRY),
    })),
  };
}

async function countMatches(prisma: PrismaClient, filtered: Prisma.Sql[]): Promise<number> {
  const [row] = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT count(*)::int AS "count" FROM "connector_directory_entries" e
    WHERE ${Prisma.join(filtered, " AND ")}`;
  return row?.count ?? 0;
}

/**
 * Logo addresses entries show that have no kept image yet or one older than `staleBefore`, the
 * most useful entries' first.
 */
export async function connectorDirectoryLogosToFetch(
  prisma: PrismaClient,
  input: { limit: number; staleBefore: Date },
): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ url: string }>>`
    SELECT e."logoUrl" AS "url"
    FROM "connector_directory_entries" e
    LEFT JOIN "connector_directory_logos" l ON l."url" = e."logoUrl"
    WHERE e."logoUrl" IS NOT NULL AND (l."url" IS NULL OR l."fetchedAt" < ${input.staleBefore})
    GROUP BY e."logoUrl"
    ORDER BY max(e."rank") DESC, e."logoUrl"
    LIMIT ${input.limit}`;
  return rows.map(({ url }) => url);
}

export async function saveConnectorDirectoryLogo(
  prisma: PrismaClient,
  url: string,
  image: string | null,
  fetchedAt: Date,
): Promise<void> {
  await prisma.connectorDirectoryLogo.upsert({
    where: { url },
    create: { url, image, fetchedAt },
    update: { image, fetchedAt },
  });
}
