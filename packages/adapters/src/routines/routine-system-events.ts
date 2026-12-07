import type { JobPublisher } from "@ploomi/adapter-kit";
import type { RoutineSystemEvent } from "@ploomi/contracts";
import { ACTIVE_RUN_STATUSES, expandSkillReferencesInPrompt } from "@ploomi/core";
import type { PrismaClient } from "@ploomi/db";
import { accountDeactivated, isUniqueViolation, spaceTakesWork } from "@ploomi/db";
import { bestEffort, getLogger } from "@ploomi/logging";
import { routineRunModelPin } from "../models/model-selection.js";
import { wakeRun } from "../runs/wakeups/wake-run.js";
import { listAgentSkillRecords } from "../tools/skill-tools.js";
import { routineGroupThreadId } from "./routine-thread.js";
import {
  ROUTINE_COMPUTER_RESTARTED_NOTE,
  routineConnectorDisconnectedNote,
} from "./routine-triggers.prompt.js";

type SystemEventDeps = { prisma: PrismaClient; jobs: Pick<JobPublisher, "enqueue"> };

/** A run per routine and occurrence of its event, so a retried signal starts nothing twice. */
export function routineSystemEventNonce(
  event: RoutineSystemEvent,
  routineId: string,
  occurrence: string,
): string {
  return `routine-event:${event}:${routineId}:${occurrence}`;
}

/**
 * Starts the routines of the bots on a computer that just started again after being stopped.
 * `startedAt` names this start, so each start runs each routine once.
 */
export async function fireComputerRestartedRoutines(
  deps: SystemEventDeps,
  computer: { id: string; startedAt: Date },
): Promise<void> {
  const routines = await deps.prisma.routine.findMany({
    where: {
      active: true,
      systemEvents: { has: "computer_restarted" },
      bot: { computerId: computer.id, archivedAt: null },
    },
    select: { id: true },
  });
  for (const routine of routines) {
    await bestEffort(
      "computer restarted routine",
      startRoutineForEvent(deps, routine.id, {
        event: "computer_restarted",
        occurrence: `${computer.id}:${computer.startedAt.getTime()}`,
        note: ROUTINE_COMPUTER_RESTARTED_NOTE,
      }),
    );
  }
}

/**
 * Starts its owner's routines in that Space when a connected app stops working. `occurrence`
 * names this loss of the connection, so each loss runs each routine once.
 */
export async function fireConnectorDisconnectedRoutines(
  deps: SystemEventDeps,
  connection: { id: string; spaceId: string; userId: string; displayName: string },
  occurrence: string,
): Promise<void> {
  const routines = await deps.prisma.routine.findMany({
    where: {
      spaceId: connection.spaceId,
      userId: connection.userId,
      active: true,
      systemEvents: { has: "connector_disconnected" },
      bot: { archivedAt: null },
    },
    select: { id: true },
  });
  for (const routine of routines) {
    await bestEffort(
      "connector disconnected routine",
      startRoutineForEvent(deps, routine.id, {
        event: "connector_disconnected",
        occurrence: `${connection.id}:${occurrence}`,
        note: routineConnectorDisconnectedNote(connection.displayName),
      }),
    );
  }
}

/**
 * One run of the routine for its event, as a timed tick would start it: in its chat, on its model,
 * as its owner, with the event's note after its prompt. Nothing starts while the routine is off,
 * its bot archived, its Space being deleted, its owner deactivated, or an earlier run of it is
 * still going, which already does the routine's work.
 */
async function startRoutineForEvent(
  deps: SystemEventDeps,
  routineId: string,
  input: { event: RoutineSystemEvent; occurrence: string; note: string },
): Promise<void> {
  const routine = await deps.prisma.routine.findUnique({
    where: { id: routineId },
    select: {
      id: true,
      spaceId: true,
      userId: true,
      botId: true,
      threadId: true,
      bot: { select: { thread: { select: { id: true } } } },
    },
  });
  if (!routine || (await accountDeactivated(deps.prisma, routine.userId))) return;
  const threadId =
    (await routineGroupThreadId(deps.prisma, routine, routine.botId)) ?? routine.bot.thread?.id;
  if (!threadId) return;
  const skills = await listAgentSkillRecords(deps.prisma, {
    spaceId: routine.spaceId,
    userId: routine.userId,
  });
  const clientNonce = routineSystemEventNonce(input.event, routine.id, input.occurrence);
  let started: { id: string } | null;
  try {
    started = await deps.prisma.$transaction(async (tx) => {
      if (!(await spaceTakesWork(tx, routine.spaceId))) return null;
      const claimed = await tx.routine.updateMany({
        where: {
          id: routine.id,
          userId: routine.userId,
          active: true,
          systemEvents: { has: input.event },
          bot: { archivedAt: null },
        },
        data: { lastRunAt: new Date() },
      });
      if (claimed.count !== 1) return null;
      const going = await tx.run.findFirst({
        where: { routineId: routine.id, status: { in: [...ACTIVE_RUN_STATUSES] } },
        select: { id: true },
      });
      if (going) return null;
      const current = await tx.routine.findUniqueOrThrow({
        where: { id: routine.id },
        select: { prompt: true, modelProvider: true, modelId: true, thinkingLevel: true },
      });
      const task = await tx.task.create({
        data: {
          spaceId: routine.spaceId,
          botId: routine.botId,
          threadId,
          userId: routine.userId,
          prompt: `${expandSkillReferencesInPrompt(current.prompt, skills)}\n\n${input.note}`,
          status: "queued",
        },
      });
      return tx.run.create({
        data: {
          spaceId: routine.spaceId,
          botId: routine.botId,
          threadId,
          taskId: task.id,
          userId: routine.userId,
          status: "queued",
          trigger: "routine",
          routineId: routine.id,
          clientNonce,
          ...routineRunModelPin(current),
        },
        select: { id: true },
      });
    });
  } catch (error) {
    // This occurrence already started its run.
    if (isUniqueViolation(error)) return;
    throw error;
  }
  if (!started) return;
  getLogger().info("routine.system_event", {
    "routine.id": routine.id,
    "run.id": started.id,
    event: input.event,
  });
  await wakeRun(deps.jobs, started.id);
}
