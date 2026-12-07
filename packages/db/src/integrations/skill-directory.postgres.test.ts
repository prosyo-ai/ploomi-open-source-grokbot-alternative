import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { asSystem } from "../database/row-security.js";
import type { SkillDirectorySkillRow } from "./skill-directory.js";
import { replaceSkillDirectorySource, searchSkillDirectory } from "./skill-directory.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

function skill(
  sourceId: string,
  name: string,
  rank: number,
  extra: Partial<SkillDirectorySkillRow> = {},
): SkillDirectorySkillRow {
  return {
    id: `${sourceId}:skills/${name}`,
    sourceId,
    name,
    description: `Use for ${name}.`,
    categories: [],
    license: "MIT",
    url: `https://example.test/${sourceId}/${name}`,
    content: `---\nname: ${name}\ndescription: Use for ${name}.\n---\n`,
    rank,
    ...extra,
  };
}

describePostgres("skill directory search (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  const search = (input: Partial<Parameters<typeof searchSkillDirectory>[1]>) =>
    searchSkillDirectory(prisma, {
      query: "",
      offset: 0,
      limit: 10,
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
    await replaceSkillDirectorySource(prisma, {
      source: { id: "first", label: "First", skillCount: 3 },
      skills: [
        skill("first", "test-driven-development", 2, { categories: ["code"] }),
        skill("first", "PDF", 2, { categories: ["productivity"] }),
        skill("first", "scribe", 2, {
          description: "Takes notes during calls.",
          categories: ["communication"],
        }),
      ],
    });
    await replaceSkillDirectorySource(prisma, {
      source: { id: "second", label: "Second", skillCount: 2 },
      skills: [
        skill("second", "pdf", 1, { categories: ["productivity"] }),
        skill("second", "meeting-notes", 1, { categories: ["productivity", "communication"] }),
      ],
    });
  });

  afterAll(async () => {
    await close?.();
  });

  it("lists a name two sources publish once, from the higher-ranked one", async () => {
    const page = await search({ withCategories: true });

    expect(page.total).toBe(4);
    expect(page.entries.map(({ id }) => id)).toEqual([
      "first:skills/PDF",
      "first:skills/scribe",
      "first:skills/test-driven-development",
      "second:skills/meeting-notes",
    ]);
    expect(page.categories).toEqual([
      { id: "communication", count: 2 },
      { id: "productivity", count: 2 },
      { id: "code", count: 1 },
    ]);
  });

  it("reads a name's separators as spaces and puts names holding the words first", async () => {
    const names = async (query: string) =>
      (await search({ query })).entries.map(({ name }) => name);

    expect(await names("test dri")).toEqual(["test-driven-development"]);
    expect(await names("notes")).toEqual(["meeting-notes", "scribe"]);
  });
});
