import type { PrismaClient } from "@ploomi/db";
import { Prisma } from "@ploomi/db";
import { bestEffort } from "@ploomi/logging";
import type { ExecutorDeps } from "../runs/executor/executor-deps.js";
import { notifyRoutineOwner } from "../runs/lifecycle/run-notifications.js";

/** A scheduled time this far gone without its run starting counts as missed. */
export const MISSED_ROUTINE_RUN_MS = 5 * 60_000;
const MISSED_ROUTINES_PER_PASS = 100;

type AlertDeps = Pick<ExecutorDeps, "prisma" | "events" | "notifications">;

/**
 * Tells each owner once about a scheduled time their routine missed: it is on and on a schedule,
 * and its run for that time has not started five minutes later, so the wakeup that starts it is
 * failing or nothing is running it. Routines in a Space being deleted or on an archived bot wait
 * on purpose and are left out. Marking the time first means a pass that races another, or a
 * failed notice, never tells the owner twice.
 */
export async function alertMissedRoutineRuns(deps: AlertDeps, now = new Date()): Promise<void> {
  const missedBy = new Date(now.getTime() - MISSED_ROUTINE_RUN_MS);
  const missed = await deps.prisma.$queryRaw<Array<{ id: string; nextRunAt: Date }>>(Prisma.sql`
    SELECT r.id, r."nextRunAt"
    FROM routines r
    INNER JOIN spaces s ON s.id = r."spaceId" AND s."deletingAt" IS NULL
    INNER JOIN bots b ON b.id = r."botId" AND b."archivedAt" IS NULL
    WHERE r.active
      AND r.watch IS NULL
      AND r."nextRunAt" <= ${missedBy}
      AND r."missedRunAlertFor" IS DISTINCT FROM r."nextRunAt"
    ORDER BY r."nextRunAt", r.id
    LIMIT ${MISSED_ROUTINES_PER_PASS}
  `);
  for (const routine of missed) {
    if (!(await markMissedRunAlerted(deps.prisma, routine))) continue;
    await bestEffort(
      "missed routine run alert",
      notifyRoutineOwner(deps, { routineId: routine.id }, (names) => ({
        title: `${names.bot} missed a scheduled run`,
        body: names.routine,
      })),
    );
  }
}

/** Claims telling the owner about this missed time; false when it was already told or ran. */
async function markMissedRunAlerted(
  prisma: Pick<PrismaClient, "routine">,
  routine: { id: string; nextRunAt: Date },
): Promise<boolean> {
  const marked = await prisma.routine.updateMany({
    where: {
      id: routine.id,
      active: true,
      nextRunAt: routine.nextRunAt,
      OR: [{ missedRunAlertFor: null }, { missedRunAlertFor: { not: routine.nextRunAt } }],
    },
    data: { missedRunAlertFor: routine.nextRunAt },
  });
  return marked.count === 1;
}

/**
 * Tells a routine run's owner that it stopped with the worker running it and is starting again:
 * its lease ran out and this claim took it back. Each claim has its own fence, so one claim
 * tells once.
 */
export async function alertReclaimedRoutineRun(
  deps: AlertDeps,
  run: { trigger: string; routineId: string | null; threadId: string },
  previousStatus: string,
): Promise<void> {
  if (run.trigger !== "routine" || !run.routineId) return;
  if (previousStatus !== "leased" && previousStatus !== "running") return;
  await bestEffort(
    "reclaimed routine run alert",
    notifyRoutineOwner(deps, { routineId: run.routineId, threadId: run.threadId }, (names) => ({
      title: `${names.bot} was interrupted`,
      body: `${names.routine} is starting again.`,
    })),
  );
}
