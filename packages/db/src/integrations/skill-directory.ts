import type { PrismaClient } from "../database/client.js";
import { Prisma } from "../database/client.js";

export type SkillDirectorySkillRow = Prisma.SkillDirectorySkillCreateManyInput;
export type SkillDirectorySourceRow = Prisma.SkillDirectorySourceCreateInput;

const WRITE_CHUNK = 200;
/** Rewriting a large collection takes a while; readers keep seeing its old skills meanwhile. */
const REPLACE_TIMEOUT_MS = 5 * 60_000;

/** Replaces one source's skills with a fresh read of it, and records the read. */
export async function replaceSkillDirectorySource(
  prisma: PrismaClient,
  input: { source: SkillDirectorySourceRow; skills: SkillDirectorySkillRow[] },
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.skillDirectorySkill.deleteMany({ where: { sourceId: input.source.id } });
      for (let at = 0; at < input.skills.length; at += WRITE_CHUNK) {
        await tx.skillDirectorySkill.createMany({ data: input.skills.slice(at, at + WRITE_CHUNK) });
      }
      await tx.skillDirectorySource.upsert({
        where: { id: input.source.id },
        create: input.source,
        update: input.source,
      });
    },
    { timeout: REPLACE_TIMEOUT_MS, maxWait: 30_000 },
  );
}

/** Records a sync that kept a source's stored skills, as they are or at a new rank. */
export async function keepSkillDirectorySource(
  prisma: PrismaClient,
  input: { source: Omit<SkillDirectorySourceRow, "skillCount">; rank: number },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.skillDirectorySkill.updateMany({
      where: { sourceId: input.source.id, rank: { not: input.rank } },
      data: { rank: input.rank },
    });
    await tx.skillDirectorySource.upsert({
      where: { id: input.source.id },
      create: input.source,
      update: input.source,
    });
  });
}

/** Forgets every source no longer synced, and its skills. */
export async function forgetOtherSkillDirectorySources(
  prisma: PrismaClient,
  keep: string[],
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.skillDirectorySkill.deleteMany({ where: { sourceId: { notIn: keep } } });
    await tx.skillDirectorySource.deleteMany({ where: { id: { notIn: keep } } });
  });
}

export function readSkillDirectorySources(prisma: PrismaClient) {
  return prisma.skillDirectorySource.findMany({ orderBy: { id: "asc" } });
}

export function readSkillDirectorySkill(prisma: PrismaClient, id: string) {
  return prisma.skillDirectorySkill.findUnique({ where: { id } });
}

type SearchRow = {
  id: string;
  sourceId: string;
  name: string;
  description: string;
  categories: string[];
  license: string;
  url: string;
};

/** Words become prefix terms, so "test dri" finds test-driven-development. */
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
 * One page of directory skills matching a search, best matches first: an exact name, then names
 * that start with the query, then names holding every word of it, then by rank. Separators in a
 * name read as spaces. A name two sources publish lists once, from the higher-ranked source, since
 * an account holds one skill of each name.
 */
export async function searchSkillDirectory(
  prisma: PrismaClient,
  input: {
    query: string;
    category?: string;
    offset: number;
    limit: number;
    /** Counts per category as well, for the first page. */
    withCategories: boolean;
  },
) {
  const query = input.query.trim().toLowerCase();
  const tsQuery = prefixQuery(query);
  const matches: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (query) {
    const words = Prisma.sql`to_tsvector('simple', regexp_replace(e."name" || ' ' || e."description", '[-_/.]+', ' ', 'g'))`;
    const contains = Prisma.sql`lower(e."name") LIKE ${`%${likeEscaped(query)}%`}`;
    matches.push(
      tsQuery
        ? Prisma.sql`(${words} @@ to_tsquery('simple', ${tsQuery}) OR ${contains})`
        : contains,
    );
  }
  const filtered = input.category
    ? [...matches, Prisma.sql`${input.category} = ANY(e."categories")`]
    : matches;
  const spaced = query.replace(/[-_/.\s]+/g, " ");
  const name = Prisma.sql`regexp_replace(lower(e."name"), '[-_/.]+', ' ', 'g')`;
  const nameHasWords = tsQuery
    ? Prisma.sql`to_tsvector('simple', ${name}) @@ to_tsquery('simple', ${tsQuery}) DESC,`
    : Prisma.empty;
  const order = query
    ? Prisma.sql`${name} = ${spaced} DESC, ${name} LIKE ${`${likeEscaped(spaced)}%`} DESC,
        ${nameHasWords} e."rank" DESC, e."name", e."id"`
    : Prisma.sql`e."rank" DESC, e."name", e."id"`;
  const listed = Prisma.sql`SELECT DISTINCT ON (lower("name")) "id", "sourceId", "name",
      "description", "categories", "license", "url", "rank"
    FROM "skill_directory_skills" ORDER BY lower("name"), "rank" DESC, "id"`;
  const [rows, [count], categories] = await Promise.all([
    prisma.$queryRaw<SearchRow[]>`
      WITH e AS (${listed})
      SELECT e."id", e."sourceId", e."name", e."description", e."categories", e."license", e."url"
      FROM e WHERE ${Prisma.join(filtered, " AND ")}
      ORDER BY ${order}
      LIMIT ${input.limit} OFFSET ${input.offset}`,
    prisma.$queryRaw<Array<{ count: number }>>`
      WITH e AS (${listed})
      SELECT count(*)::int AS "count" FROM e WHERE ${Prisma.join(filtered, " AND ")}`,
    input.withCategories
      ? prisma.$queryRaw<Array<{ id: string; count: number }>>`
          WITH e AS (${listed})
          SELECT c AS "id", count(*)::int AS "count"
          FROM e, unnest(e."categories") c
          WHERE ${Prisma.join(matches, " AND ")}
          GROUP BY c ORDER BY count(*) DESC, c`
      : Promise.resolve([]),
  ]);
  return { total: count?.count ?? 0, entries: rows, categories };
}
