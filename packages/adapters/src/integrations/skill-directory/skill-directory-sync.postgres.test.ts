import type { PrismaClient } from "@ploomi/db";
import { asSystem, createDb } from "@ploomi/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DirectorySkill, SkillDirectorySource } from "./skill-directory-source.js";
import { syncSkillDirectory } from "./skill-directory-sync.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

function skill(name: string): DirectorySkill {
  return {
    path: `skills/${name}`,
    name,
    description: `Write ${name} for a meeting.`,
    content: `---\nname: ${name}\ndescription: Write ${name} for a meeting.\n---\n`,
    files: { "LICENSE.txt": "MIT License" },
    license: "MIT",
    url: `https://example.test/${name}`,
  };
}

function source(id: string, fetch: SkillDirectorySource["fetch"]): SkillDirectorySource {
  return { id, label: id, homepage: `https://example.test/${id}`, fetch };
}

describePostgres("skill directory sync (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  const stored = () =>
    prisma.skillDirectorySkill.findMany({
      orderBy: { id: "asc" },
      select: { id: true, rank: true, categories: true },
    });
  const sources = () =>
    prisma.skillDirectorySource.findMany({
      orderBy: { id: "asc" },
      select: { id: true, revision: true, skillCount: true, error: true },
    });

  beforeAll(() => {
    const db = createDb(databaseUrl!);
    prisma = asSystem(db.prisma);
    close = async () => {
      await db.prisma.$disconnect();
      await db.pool.end();
    };
  });

  afterAll(async () => {
    await close?.();
  });

  it("keeps a source's skills while it is unchanged or failing, and forgets one no longer read", async () => {
    await syncSkillDirectory({
      prisma,
      sources: [
        source("notes", async () => ({ kind: "full", revision: "r1", skills: [skill("minutes")] })),
        source("drafts", async () => ({ kind: "full", revision: "d1", skills: [skill("memo")] })),
      ],
    });
    expect(await stored()).toEqual([
      { id: "drafts:skills/memo", rank: 1, categories: ["communication"] },
      { id: "notes:skills/minutes", rank: 2, categories: ["communication"] },
    ]);

    const asked: Array<string | null> = [];
    const unchanged = source("notes", async (state) => {
      asked.push(state.revision);
      return { kind: "unchanged" };
    });
    await syncSkillDirectory({
      prisma,
      sources: [
        source("drafts", async () => {
          throw new Error("Request failed: HTTP 503");
        }),
        unchanged,
      ],
    });
    expect(asked).toEqual(["r1"]);
    expect(await stored()).toEqual([
      { id: "drafts:skills/memo", rank: 2, categories: ["communication"] },
      { id: "notes:skills/minutes", rank: 1, categories: ["communication"] },
    ]);
    expect(await sources()).toEqual([
      { id: "drafts", revision: "d1", skillCount: 1, error: "Request failed: HTTP 503" },
      { id: "notes", revision: "r1", skillCount: 1, error: null },
    ]);

    await syncSkillDirectory({ prisma, sources: [unchanged] });
    expect(await stored()).toEqual([
      { id: "notes:skills/minutes", rank: 1, categories: ["communication"] },
    ]);
    expect((await sources()).map(({ id }) => id)).toEqual(["notes"]);
  });
});
