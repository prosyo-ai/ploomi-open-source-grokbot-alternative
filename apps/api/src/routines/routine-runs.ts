import { ORPCError } from "@orpc/server";
import type {
  Actor,
  RoutineHistory,
  RoutineRun,
  RoutineRunCursor,
  RunVerification,
} from "@ploomi/contracts";
import { messageVerification, ROUTINE_HISTORY_PAGE_SIZE } from "@ploomi/contracts";
import { runFailureError } from "@ploomi/core";
import type { PrismaClient } from "@ploomi/db";
import { Prisma, storedMessageBlocks } from "@ploomi/db";

export async function listRoutineRuns(
  prisma: PrismaClient,
  actor: Actor,
  routineId: string,
  before?: RoutineRunCursor,
  limit = ROUTINE_HISTORY_PAGE_SIZE,
): Promise<RoutineHistory> {
  const routine = await prisma.routine.findFirst({
    where: {
      id: routineId,
      spaceId: actor.spaceId,
      bot: { archivedAt: null },
    },
    select: { botId: true },
  });
  if (!routine) throw new ORPCError("NOT_FOUND");

  const rows = await prisma.run.findMany({
    where: {
      routineId,
      botId: routine.botId,
      spaceId: actor.spaceId,
      ...(before
        ? {
            OR: [
              { createdAt: { lt: new Date(before.createdAt) } },
              { createdAt: new Date(before.createdAt), id: { lt: before.id } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      botId: true,
      threadId: true,
      thread: { select: { groupId: true } },
      status: true,
      error: true,
      lateSince: true,
      createdAt: true,
      startedAt: true,
      completedAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const runs = rows.slice(0, limit);
  const last = runs.at(-1);
  const nextCursor =
    rows.length > limit && last ? { id: last.id, createdAt: last.createdAt.toISOString() } : null;
  // Routine runs can finish silently. A chat link opens the first message a run posted.
  const messages = runs.length
    ? await prisma.$queryRaw<Array<{ id: string; runId: string; threadId: string }>>(Prisma.sql`
        SELECT DISTINCT ON (m."runId") m.id, m."runId", m."threadId"
        FROM messages m
        INNER JOIN runs r ON r.id = m."runId" AND r."threadId" = m."threadId"
        INNER JOIN threads t ON t.id = m."threadId"
        WHERE r.id IN (${Prisma.join(runs.map((run) => run.id))})
          AND r."spaceId" = ${actor.spaceId}
          AND t."spaceId" = ${actor.spaceId}
          AND m.role = 'bot'
        ORDER BY m."runId", m.seq
      `)
    : [];
  const replyByRun = new Map(messages.map((message) => [message.runId, message.id]));
  const verificationByRun = await runVerifications(
    prisma,
    actor.spaceId,
    runs.filter((run) => run.status === "completed").map((run) => run.id),
  );
  return {
    nextCursor,
    runs: runs.map((run) => ({
      id: run.id,
      botId: run.botId,
      groupId: run.thread.groupId,
      status: run.status as RoutineRun["status"],
      error: runFailureError({ type: `run.${run.status}`, payload: { error: run.error } }),
      createdAt: run.createdAt.toISOString(),
      startedAt: run.startedAt?.toISOString() ?? null,
      lateSince: run.lateSince?.toISOString() ?? null,
      completedAt: run.completedAt?.toISOString() ?? null,
      messageId: replyByRun.get(run.id) ?? null,
      ...(verificationByRun.has(run.id) ? { verification: verificationByRun.get(run.id) } : {}),
    })),
  };
}

/** What each finished run's reply says about evidence for its work, where it says anything. */
async function runVerifications(
  prisma: PrismaClient,
  spaceId: string,
  runIds: string[],
): Promise<Map<string, RunVerification>> {
  if (!runIds.length) return new Map();
  const replies = await prisma.message.findMany({
    where: { runId: { in: runIds }, role: "bot", thread: { spaceId } },
    select: { id: true, runId: true, blocks: true },
  });
  const verifications = new Map<string, RunVerification>();
  for (const reply of replies) {
    const verification = messageVerification(storedMessageBlocks(reply));
    if (reply.runId && verification) verifications.set(reply.runId, verification);
  }
  return verifications;
}
