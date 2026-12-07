/** One skill as a public collection publishes it. */
export type DirectorySkill = {
  /** The skill's folder in the collection, which stays the same from one read to the next. */
  path: string;
  name: string;
  description: string;
  /** Its SKILL.md, as text. */
  content: string;
  /** Text files added with it, by path inside the skill, including its license notice. */
  files: Record<string, string>;
  /** SPDX identifier of the license it is published under. */
  license: string;
  /** Where it is published, at the version read. */
  url: string;
};

export type SkillDirectoryFetch =
  /** The collection is still at the revision the last read saw. */
  | { kind: "unchanged" }
  /** Every skill the collection publishes under a permissive license now. */
  | { kind: "full"; revision: string; skills: DirectorySkill[] };

/** A public collection of skills that anyone may copy and share under its license. */
export interface SkillDirectorySource {
  readonly id: string;
  /** How the collection names itself, for attribution. */
  readonly label: string;
  readonly homepage: string;
  fetch(state: { revision: string | null }, signal: AbortSignal): Promise<SkillDirectoryFetch>;
}
