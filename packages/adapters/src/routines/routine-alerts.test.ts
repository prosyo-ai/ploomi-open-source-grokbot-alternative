import { describe, expect, it, vi } from "vitest";
import type { ExecutorDeps } from "../runs/executor/executor-deps.js";
import {
  alertMissedRoutineRuns,
  alertReclaimedRoutineRun,
  MISSED_ROUTINE_RUN_MS,
} from "./routine-alerts.js";

vi.mock("../notifications/notification-identity.js", () => ({
  notificationIdentity: async () => undefined,
}));

const due = new Date("2026-12-02T09:00:00Z");

function deps({ notify = true } = {}) {
  const routine = { id: "routine-1", nextRunAt: due, missedRunAlertFor: null as Date | null };
  const publishChatAlert = vi.fn();
  const queryRaw = vi.fn(async () => [{ id: routine.id, nextRunAt: routine.nextRunAt }]);
  const value = {
    prisma: {
      $queryRaw: queryRaw,
      routine: {
        updateMany: async ({
          where,
          data,
        }: {
          where: { nextRunAt: Date };
          data: { missedRunAlertFor: Date };
        }) => {
          const claimable =
            where.nextRunAt.getTime() === routine.nextRunAt.getTime() &&
            routine.missedRunAlertFor?.getTime() !== routine.nextRunAt.getTime();
          if (claimable) routine.missedRunAlertFor = data.missedRunAlertFor;
          return { count: claimable ? 1 : 0 };
        },
        findUnique: async () => ({
          name: "Daily brief",
          notify,
          spaceId: "space-1",
          userId: "user-1",
          threadId: null,
          bot: {
            id: "bot-1",
            name: "Scout",
            color: "#000000",
            avatarSet: "",
            thread: { id: "thread-1" },
          },
        }),
      },
      thread: { findFirst: async () => ({ groupId: null }) },
    },
    events: { publishChatAlert },
  } as unknown as Pick<ExecutorDeps, "prisma" | "events" | "notifications">;
  return { value, publishChatAlert, queryRaw };
}

describe("alertMissedRoutineRuns", () => {
  it("tells the owner once about a scheduled time missed by five minutes", async () => {
    const { value, publishChatAlert, queryRaw } = deps();
    const now = new Date(due.getTime() + MISSED_ROUTINE_RUN_MS);

    await alertMissedRoutineRuns(value, now);
    await alertMissedRoutineRuns(value, now);

    expect(queryRaw.mock.calls[0]).toContainEqual(
      expect.objectContaining({ values: expect.arrayContaining([due]) }),
    );
    await vi.waitFor(() => expect(publishChatAlert).toHaveBeenCalledTimes(1));
    expect(publishChatAlert).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        kind: "failure",
        title: "Scout missed a scheduled run",
        body: "Daily brief",
        threadId: "thread-1",
      }),
    );
  });

  it("stays quiet for a routine that does not notify", async () => {
    const { value, publishChatAlert } = deps({ notify: false });
    await alertMissedRoutineRuns(value, new Date(due.getTime() + MISSED_ROUTINE_RUN_MS));
    expect(publishChatAlert).not.toHaveBeenCalled();
  });
});

describe("alertReclaimedRoutineRun", () => {
  const run = { trigger: "routine", routineId: "routine-1", threadId: "thread-1" };

  it("tells the owner a routine run whose lease ran out is starting again", async () => {
    const { value, publishChatAlert } = deps();
    await alertReclaimedRoutineRun(value, run, "running");
    await vi.waitFor(() =>
      expect(publishChatAlert).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({
          title: "Scout was interrupted",
          body: "Daily brief is starting again.",
        }),
      ),
    );
  });

  it("says nothing when a queued run starts", async () => {
    const { value, publishChatAlert } = deps();
    await alertReclaimedRoutineRun(value, run, "queued");
    expect(publishChatAlert).not.toHaveBeenCalled();
  });
});
