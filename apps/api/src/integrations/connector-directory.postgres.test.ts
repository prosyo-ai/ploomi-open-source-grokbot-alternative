import type { ManagedConnectorProvider } from "@ploomi/adapter-kit";
import type { PrismaClient } from "@ploomi/db";
import { asSystem, createDb, replaceConnectorDirectory } from "@ploomi/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectorDirectoryPage } from "./connector-directory.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

describePostgres("connector directory page (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  const provider = { describe: () => ({ id: "provider" }) } as ManagedConnectorProvider;
  const page = (
    configured: boolean,
    input: { query?: string; cursor?: number; limit?: number } = {},
  ) =>
    connectorDirectoryPage(
      {
        prisma,
        managedProviders: () => [provider],
        integrationSettings: { has: () => true, configured: async () => configured },
      },
      { query: "", cursor: 0, limit: 10, ...input },
    );

  beforeAll(async () => {
    const db = createDb(databaseUrl!);
    prisma = asSystem(db.prisma);
    close = async () => {
      await db.prisma.$disconnect();
      await db.pool.end();
    };
    const listing = (sourceId: string, entryId: string, kind: string, endpoint: string) => ({
      sourceId,
      externalId: `${entryId}-${kind}`,
      entryId,
      name: entryId,
      categories: [],
      kind,
      endpoint,
    });
    await replaceConnectorDirectory(prisma, {
      sources: [
        { id: "registry", label: "Registry", homepage: "https://registry.test", listingCount: 1 },
        { id: "provider", label: "provider", managed: true, listingCount: 2 },
      ],
      entries: [
        { id: "slack", name: "Slack", categories: [], sources: ["provider", "registry"], rank: 2 },
        {
          id: "managed-only",
          name: "Managed Only",
          categories: [],
          sources: ["provider"],
          rank: 1,
        },
      ],
      listings: [
        listing("provider", "slack", "managed", "slack"),
        listing("registry", "slack", "mcp", "https://mcp.slack.test/mcp"),
        listing("provider", "managed-only", "managed", "managed-only"),
      ],
    });
  });

  afterAll(async () => {
    await prisma.connectorDirectoryListing.deleteMany({});
    await prisma.connectorDirectoryEntry.deleteMany({});
    await prisma.connectorDirectorySource.deleteMany({});
    await close();
  });

  it("offers a provider's apps, verified, while the operator has it set up", async () => {
    const result = await page(true);
    expect(result.total).toBe(2);
    expect(result.entries[0]?.methods).toEqual([
      {
        kind: "managed",
        connectorId: "provider",
        slug: "slack",
        sourceId: "provider",
        verified: true,
      },
      {
        kind: "mcp",
        url: "https://mcp.slack.test/mcp",
        auth: null,
        headerName: null,
        sourceId: "registry",
        verified: false,
      },
    ]);
    expect(result.sources).toEqual([
      { id: "registry", label: "Registry", url: "https://registry.test", syncedAt: null },
    ]);
  });

  it("hides a provider's apps and ways to connect once it is no longer set up", async () => {
    const result = await page(false);
    expect(result.total).toBe(1);
    expect(
      result.entries.map(({ name, methods }) => [name, methods.map(({ kind }) => kind)]),
    ).toEqual([["Slack", ["mcp"]]]);
  });

  it("gives the next page's cursor only while more entries match", async () => {
    expect((await page(true, { limit: 1 })).nextCursor).toBe(1);
    expect((await page(true, { limit: 1, cursor: 1 })).nextCursor).toBeNull();
  });
});
