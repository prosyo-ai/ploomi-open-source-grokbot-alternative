import type { RunVerification } from "@ploomi/contracts";
import type { PrismaClient } from "@ploomi/db";
import { toolCompletionOutcome } from "../turn/tool-completion-audit.js";

/** Runs that carry out a job they were handed (a routine, a ticket), so they are expected to act. */
const TASK_RUN_TRIGGERS: ReadonlySet<string> = new Set(["routine", "tickets"]);

/**
 * Calls that report on the work instead of doing it: a message to the person or another bot, or a
 * ticket's own status and comments. What they return never shows that the work happened.
 */
const REPORTING_TOOLS = [
  "message_user",
  "ask_user",
  "message_bot",
  "ticket_update",
  "ticket_comment",
];

/** The most recent completed actions a run's evidence is looked for in. */
const EVIDENCE_EFFECTS_MAX = 200;
const EVIDENCE_DEPTH_MAX = 8;

/**
 * Field names whose value names what an action made or changed: an id, a link, a hash or a path.
 * A screen's frame id only names a screenshot.
 */
const EVIDENCE_FIELD =
  /^(?:id|uuid|sha|hash|digest|url|href|link|permalink|path)$|(?:Id|_id|Url|_url|Hash|_hash|Sha|_sha|Path|_path)$/;
const NOT_EVIDENCE_FIELDS: ReadonlySet<string> = new Set(["frameId", "executionId"]);
const WEB_ADDRESS = /^https?:\/\/\S+$/;

function isIdentifier(value: unknown): boolean {
  return (
    (typeof value === "string" && value.trim().length > 0) ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

/**
 * Whether a completed action's stored result names something it made or changed: an identifying
 * field, a web address, or the same inside JSON a tool returned as text. Only the result's
 * structure is read, never what its prose says.
 */
export function resultHasEvidence(value: unknown, depth = 0): boolean {
  if (depth > EVIDENCE_DEPTH_MAX) return false;
  if (typeof value === "string") {
    const text = value.trim();
    if (WEB_ADDRESS.test(text)) return true;
    if (!text.startsWith("{") && !text.startsWith("[")) return false;
    try {
      return resultHasEvidence(JSON.parse(text), depth + 1);
    } catch {
      return false;
    }
  }
  if (Array.isArray(value)) return value.some((item) => resultHasEvidence(item, depth + 1));
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(
    ([key, field]) =>
      (EVIDENCE_FIELD.test(key) && !NOT_EVIDENCE_FIELDS.has(key) && isIdentifier(field)) ||
      resultHasEvidence(field, depth + 1),
  );
}

/**
 * What a finished run's reply says about evidence for its work. `verified` when an action it took
 * completed successfully and its result names what it made or changed. `unverified` for a task
 * run that tried to change something and has no such result. Undefined otherwise: a run that only
 * read and reported (a daily summary) claims no action, so it is not flagged.
 */
export async function runVerification(
  prisma: Pick<PrismaClient, "externalEffect">,
  run: { id: string; trigger: string },
): Promise<RunVerification | undefined> {
  const effects = await prisma.externalEffect.findMany({
    where: { runId: run.id, kind: { notIn: REPORTING_TOOLS } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: EVIDENCE_EFFECTS_MAX,
    select: { kind: true, result: true, status: true },
  });
  const evidenced = effects.some(
    (effect) =>
      effect.status === "completed" &&
      toolCompletionOutcome({
        name: effect.kind,
        executionId: "",
        durationMs: 0,
        result: effect.result,
      }) === "succeeded" &&
      resultHasEvidence(effect.result),
  );
  if (evidenced) return "verified";
  return effects.length > 0 && TASK_RUN_TRIGGERS.has(run.trigger) ? "unverified" : undefined;
}
