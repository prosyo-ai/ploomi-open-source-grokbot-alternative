import * as z from "zod";

/** Skills one directory page holds when the client does not ask for another size. */
export const SKILL_DIRECTORY_PAGE_SIZE = 24;
/** How far into one search a client may page. */
export const SKILL_DIRECTORY_MAX_OFFSET = 10_000;

const SkillDirectoryId = z.string().min(1).max(600);

/** A skill a public collection publishes under a license that lets anyone share it. */
export const SkillDirectoryEntrySchema = z.object({
  id: SkillDirectoryId,
  name: z.string(),
  description: z.string(),
  categories: z.array(z.string()),
  /** The collection it comes from. */
  sourceId: z.string(),
  /** SPDX identifier of the license it is published under. */
  license: z.string(),
  /** Where it is published, at the version listed. */
  url: z.string(),
});
export type SkillDirectoryEntry = z.infer<typeof SkillDirectoryEntrySchema>;

export const SkillDirectorySkillSchema = SkillDirectoryEntrySchema.extend({
  /** How the collection it comes from names itself. */
  sourceLabel: z.string(),
  /** Its SKILL.md, as text. */
  content: z.string(),
  /** Paths of the text files added with it, such as its license notice. */
  files: z.array(z.string()),
});
export type SkillDirectorySkill = z.infer<typeof SkillDirectorySkillSchema>;

export const SkillDirectorySearchInputSchema = z.object({
  query: z.string().trim().max(200).default(""),
  category: z.string().trim().min(1).max(40).optional(),
  /** Skills to skip: the `nextCursor` of the page before. */
  cursor: z.number().int().min(0).max(SKILL_DIRECTORY_MAX_OFFSET).default(0),
  limit: z.number().int().min(1).max(50).default(SKILL_DIRECTORY_PAGE_SIZE),
});
export type SkillDirectorySearchInput = z.input<typeof SkillDirectorySearchInputSchema>;

export const SkillDirectoryPageSchema = z.object({
  /** Skills matching the query and category, on every page. */
  total: z.number().int().min(0),
  entries: z.array(SkillDirectoryEntrySchema),
  nextCursor: z.number().int().min(0).nullable(),
  /** How many skills matching the query each category holds; only on the first page. */
  categories: z.array(z.object({ id: z.string(), count: z.number().int().min(0) })),
});
export type SkillDirectoryPage = z.infer<typeof SkillDirectoryPageSchema>;

export const SkillDirectoryIdInputSchema = z.object({ id: SkillDirectoryId });
