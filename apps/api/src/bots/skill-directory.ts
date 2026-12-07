import type {
  SkillDirectoryPage,
  SkillDirectorySearchInput,
  SkillDirectorySkill,
} from "@ploomi/contracts";
import { SKILL_DIRECTORY_MAX_OFFSET, SKILL_DIRECTORY_PAGE_SIZE } from "@ploomi/contracts";
import { ClientError } from "@ploomi/core";
import type { PrismaClient } from "@ploomi/db";
import {
  readJsonColumn,
  readSkillDirectorySkill,
  readSkillDirectorySources,
  searchSkillDirectory,
} from "@ploomi/db";
import { z } from "zod";

const StoredFiles = z.record(z.string(), z.string());

/** One page of the skill directory. */
export async function skillDirectoryPage(
  prisma: PrismaClient,
  input: SkillDirectorySearchInput,
): Promise<SkillDirectoryPage> {
  const cursor = input.cursor ?? 0;
  const limit = input.limit ?? SKILL_DIRECTORY_PAGE_SIZE;
  const page = await searchSkillDirectory(prisma, {
    query: input.query ?? "",
    category: input.category,
    offset: cursor,
    limit,
    withCategories: cursor === 0,
  });
  const next = cursor + page.entries.length;
  return {
    total: page.total,
    entries: page.entries,
    nextCursor:
      page.entries.length === limit && next < page.total && next <= SKILL_DIRECTORY_MAX_OFFSET
        ? next
        : null,
    categories: page.categories,
  };
}

/** A directory skill as stored: its SKILL.md and the text files that go with it. */
export async function readDirectorySkill(prisma: PrismaClient, id: string) {
  const row = await readSkillDirectorySkill(prisma, id);
  if (!row) throw new ClientError("NOT_FOUND", "This skill is no longer listed.");
  const files = readJsonColumn(
    StoredFiles,
    row.files,
    { table: "skill_directory_skills", column: "files", id },
    "reject",
  );
  return { ...row, files };
}

export async function skillDirectorySkill(
  prisma: PrismaClient,
  id: string,
): Promise<SkillDirectorySkill> {
  const [{ content, files, ...row }, sources] = await Promise.all([
    readDirectorySkill(prisma, id),
    readSkillDirectorySources(prisma),
  ]);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categories: row.categories,
    sourceId: row.sourceId,
    sourceLabel: sources.find((source) => source.id === row.sourceId)?.label ?? row.sourceId,
    license: row.license,
    url: row.url,
    content,
    files: Object.keys(files).sort(),
  };
}
