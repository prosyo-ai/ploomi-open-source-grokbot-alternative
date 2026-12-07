import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { asSystem } from "../database/row-security.js";
import type { ConnectorDirectoryEntryRow } from "./connector-directory.js";
import {
  connectorDirectoryLogosToFetch,
  replaceConnectorDirectory,
  saveConnectorDirectoryLogo,
  searchConnectorDirectory,
} from "./connector-directory.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

function entry(id: string, name: string, extra: Partial<ConnectorDirectoryEntryRow> = {}) {
  return {
    id,
    name,
    description: "",
    categories: [],
    sources: ["registry"],
    rank: 0,
    ...extra,
  } satisfies ConnectorDirectoryEntryRow;
}

describePostgres("connector directory search (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  const search = (input: Partial<Parameters<typeof searchConnectorDirectory>[1]>) =>
    searchConnectorDirectory(prisma, {
      query: "",
      offset: 0,
      limit: 10,
      hiddenSources: [],
      withCategories: false,
      ...input,
    });

  beforeAll(async () => {
    const db = createDb(databaseUrl!);
    prisma = asSystem(db.prisma);
    close = async () => {
      await db.prisma.$disconnect();
      await db.pool.end();
    };
    await replaceConnectorDirectory(prisma, {
      sources: [{ id: "registry", label: "Registry" }],
      entries: [
        entry("slack-tools", "Slack Tools", { rank: 50, categories: ["communication"] }),
        entry("slack", "Slack", { rank: 10, logoUrl: "https://logos.test/slack.png" }),
        entry("notes", "Notes", {
          rank: 100,
          description: "Keeps slack notes",
          categories: ["productivity"],
        }),
        entry("weather", "Weather Now", { rank: 30, categories: ["web", "productivity"] }),
        entry("maps", "Maps 100%", { rank: 20, categories: ["web"] }),
      ],
      listings: ["slack-tools", "slack", "notes", "weather", "maps"].map((id) => ({
        sourceId: "registry",
        externalId: id,
        entryId: id,
        name: id,
        categories: [],
        kind: "mcp",
        endpoint: `https://${id}.test/mcp`,
      })),
    });
  });

  afterAll(async () => {
    await prisma.connectorDirectoryListing.deleteMany({});
    await prisma.connectorDirectoryEntry.deleteMany({});
    await prisma.connectorDirectorySource.deleteMany({});
    await prisma.connectorDirectoryLogo.deleteMany({});
    await close();
  });

  it("puts an exact name first, then names starting with the query, then other matches", async () => {
    const page = await search({ query: "Slack" });
    expect(page.entries.map(({ id }) => id)).toEqual(["slack", "slack-tools", "notes"]);
    expect(page.total).toBe(3);
  });

  it("matches word prefixes and treats LIKE wildcards in a query as text", async () => {
    expect((await search({ query: "wea no" })).entries.map(({ id }) => id)).toEqual(["weather"]);
    expect((await search({ query: "100%" })).entries.map(({ id }) => id)).toEqual(["maps"]);
  });

  it("browses by rank in pages, counting every match on each page", async () => {
    const first = await search({ limit: 2 });
    const second = await search({ limit: 2, offset: 2 });
    expect([...first.entries, ...second.entries].map(({ id }) => id)).toEqual([
      "notes",
      "slack-tools",
      "weather",
      "maps",
    ]);
    expect([first.total, second.total]).toEqual([5, 5]);
    expect((await search({ limit: 2, offset: 6 })).total).toBe(5);
  });

  it("filters by category and counts categories over the query, not the category", async () => {
    const page = await search({ category: "web", withCategories: true });
    expect(page.entries.map(({ id }) => id)).toEqual(["weather", "maps"]);
    expect(page.categories).toEqual([
      { id: "productivity", count: 2 },
      { id: "web", count: 2 },
      { id: "communication", count: 1 },
    ]);
  });

  it("serves a kept logo and fetches each missing one once", async () => {
    expect(
      await connectorDirectoryLogosToFetch(prisma, { limit: 10, staleBefore: new Date(0) }),
    ).toEqual(["https://logos.test/slack.png"]);
    await saveConnectorDirectoryLogo(
      prisma,
      "https://logos.test/slack.png",
      "data:image/png;base64,AA",
      new Date(),
    );
    expect(
      await connectorDirectoryLogosToFetch(prisma, { limit: 10, staleBefore: new Date(0) }),
    ).toEqual([]);
    expect((await search({ query: "slack" })).entries[0]?.logo).toBe("data:image/png;base64,AA");
  });
});
