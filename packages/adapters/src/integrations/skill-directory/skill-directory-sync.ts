import type { JobPublisher } from "@ploomi/adapter-kit";
import { skillDirectorySyncJob } from "@ploomi/adapter-kit";
import { directoryCategories } from "@ploomi/core";
import type { PrismaClient } from "@ploomi/db";
import {
  forgetOtherSkillDirectorySources,
  keepSkillDirectorySource,
  LeaseHeldError,
  readSkillDirectorySources,
  replaceSkillDirectorySource,
  withLease,
} from "@ploomi/db";
import { bestEffort, getLogger } from "@ploomi/logging";
import { anthropicSkills } from "../../providers/skill-directory/anthropic-skills/anthropic-skills.js";
import { awesomeCopilotSkills } from "../../providers/skill-directory/awesome-copilot/awesome-copilot.js";
import { cloudflareSkills } from "../../providers/skill-directory/cloudflare-skills/cloudflare-skills.js";
import { huggingfaceSkills } from "../../providers/skill-directory/huggingface-skills/huggingface-skills.js";
import { openaiSkills } from "../../providers/skill-directory/openai-skills/openai-skills.js";
import { superpowersSkills } from "../../providers/skill-directory/superpowers/superpowers.js";
import { wshobsonAgentsSkills } from "../../providers/skill-directory/wshobson-agents/wshobson-agents.js";
import type { SkillDirectorySource } from "./skill-directory-source.js";

/**
 * Every public collection this build can read, by id. Earlier ones list first, and their copy of a
 * skill shows when two publish one of the same name.
 */
const PUBLIC_SOURCES: Record<string, () => SkillDirectorySource> = {
  "anthropic-skills": () => anthropicSkills(),
  "openai-skills": () => openaiSkills(),
  superpowers: () => superpowersSkills(),
  "huggingface-skills": () => huggingfaceSkills(),
  "cloudflare-skills": () => cloudflareSkills(),
  "wshobson-agents": () => wshobsonAgentsSkills(),
  "awesome-copilot": () => awesomeCopilotSkills(),
};

/**
 * The public collections `setting` names, comma separated, in the order listed. Unset reads all of
 * them; "none" or an empty value reads none, for a server that must not reach them.
 */
export function publicSkillSources(setting: string | undefined): SkillDirectorySource[] {
  if (setting === undefined) return Object.values(PUBLIC_SOURCES).map((create) => create());
  const ids = setting
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id && id !== "none");
  const unknown = ids.filter((id) => !PUBLIC_SOURCES[id]);
  if (unknown.length) {
    throw new Error(
      `SKILL_DIRECTORY_SOURCES names unknown collections: ${unknown.join(", ")}. Known: ${Object.keys(PUBLIC_SOURCES).join(", ")}`,
    );
  }
  return [...new Set(ids)].map((id) => PUBLIC_SOURCES[id]!());
}

export type SkillDirectorySyncDeps = {
  prisma: PrismaClient;
  /** The collections to read, highest ranked first; see `publicSkillSources`. */
  sources: SkillDirectorySource[];
  now?: () => Date;
};

/** Lets one sync run at a time across workers, and lapses soon after one dies. */
const SYNC_LEASE = { key: "skill-directory.sync", ttlMs: 5 * 60_000 };

/**
 * Reads every source that changed since its last read and replaces its stored skills. A source
 * that fails keeps the skills it had and records why. Answers false when another worker is
 * already syncing.
 */
export async function syncSkillDirectory(
  deps: SkillDirectorySyncDeps,
  options: { signal?: AbortSignal } = {},
): Promise<boolean> {
  try {
    await withLease(
      deps.prisma,
      SYNC_LEASE.key,
      { ttlMs: SYNC_LEASE.ttlMs, signal: options.signal },
      (lease) => syncSources(deps, lease.signal),
    );
    return true;
  } catch (error) {
    if (error instanceof LeaseHeldError) return false;
    throw error;
  }
}

async function syncSources(deps: SkillDirectorySyncDeps, signal: AbortSignal) {
  const stored = new Map(
    (await readSkillDirectorySources(deps.prisma)).map((source) => [source.id, source]),
  );
  const failed: string[] = [];
  let skills = 0;
  for (const [index, source] of deps.sources.entries()) {
    const rank = deps.sources.length - index;
    const previous = stored.get(source.id);
    const record = {
      id: source.id,
      label: source.label,
      homepage: source.homepage || null,
      revision: previous?.revision ?? null,
      syncedAt: deps.now?.() ?? new Date(),
      error: null as string | null,
    };
    try {
      const result = await source.fetch({ revision: previous?.revision ?? null }, signal);
      if (result.kind === "unchanged") {
        await keepSkillDirectorySource(deps.prisma, { source: record, rank });
        skills += previous?.skillCount ?? 0;
        continue;
      }
      signal.throwIfAborted();
      await replaceSkillDirectorySource(deps.prisma, {
        source: { ...record, revision: result.revision, skillCount: result.skills.length },
        skills: result.skills.map((skill) => ({
          id: `${source.id}:${skill.path}`,
          sourceId: source.id,
          name: skill.name,
          description: skill.description,
          categories: directoryCategories([], `${skill.name} ${skill.description}`),
          license: skill.license,
          url: skill.url,
          content: skill.content,
          files: skill.files,
          rank,
        })),
      });
      skills += result.skills.length;
    } catch (error) {
      signal.throwIfAborted();
      getLogger().warn("skill_directory.source_failed", { source: source.id, error });
      failed.push(source.id);
      await keepSkillDirectorySource(deps.prisma, {
        source: {
          ...record,
          syncedAt: previous?.syncedAt ?? null,
          error: error instanceof Error ? error.message.slice(0, 500) : "Sync failed",
        },
        rank,
      });
      skills += previous?.skillCount ?? 0;
    }
  }
  await forgetOtherSkillDirectorySources(
    deps.prisma,
    deps.sources.map(({ id }) => id),
  );
  getLogger().info("skill_directory.synced", { skills, failed });
}

const SYNC_EVERY_MS = 24 * 60 * 60_000;

/**
 * The `skill-directory.sync` job: one sync, then the next a day on. A failed sync fails the job,
 * so the queue retries it.
 */
export function skillDirectorySyncJobHandler(
  deps: SkillDirectorySyncDeps & { jobs: Pick<JobPublisher, "enqueue"> },
) {
  return async (): Promise<void> => {
    await syncSkillDirectory(deps);
    const now = (deps.now?.() ?? new Date()).getTime();
    await deps.jobs.enqueue(skillDirectorySyncJob(new Date(now + SYNC_EVERY_MS)));
  };
}

/**
 * Syncs soon after a worker starts, so a new deployment fills the directory without waiting a
 * day. A source still at the revision it was read at is not read again, so it is cheap.
 */
export function scheduleSkillDirectorySync(jobs: Pick<JobPublisher, "enqueue">) {
  return bestEffort(
    "schedule the skill directory sync",
    jobs.enqueue(skillDirectorySyncJob(new Date())),
  );
}
