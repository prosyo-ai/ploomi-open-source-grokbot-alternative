import type { BackgroundJob } from "@ploomi/adapter-kit";
import type { PrismaClient } from "@ploomi/db";
import { describe, expect, it, vi } from "vitest";
import {
  fireComputerRestartedRoutines,
  fireConnectorDisconnectedRoutines,
  routineSystemEventNonce,
} from "./routine-system-events.js";

const startedAt = new Date("2026-12-02T09:00:00Z");

function fixture({ going = null as { id: string } | null } = {}) {
  const runs: Array<{ clientNonce: string }> = [];
  const tx = {
    $queryRaw: vi.fn(async () => []),
    space: { findUnique: vi.fn(async () => null) },
    routine: {
      updateMany: vi.fn(async () => ({ count: 1 })),
      findUniqueOrThrow: vi.fn(async () => ({
        prompt: "Start the dev server again.",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      })),
    },
    run: {
      findFirst: vi.fn(async () => going),
      create: vi.fn(async ({ data }: { data: { clientNonce: string } }) => {
        // The unique key a second start of the same occurrence hits.
        if (runs.some((run) => run.clientNonce === data.clientNonce))
          throw Object.assign(new Error("duplicate"), { code: "P2002" });
        runs.push(data);
        return { id: `run-${runs.length}` };
      }),
    },
    task: { create: vi.fn(async () => ({ id: "task-1" })) },
  };
  const prisma = {
    user: { findUnique: vi.fn(async () => null) },
    routine: {
      findMany: vi.fn(async () => [{ id: "routine-1" }]),
      findUnique: vi.fn(async () => ({
        id: "routine-1",
        spaceId: "space-1",
        userId: "user-1",
        botId: "bot-1",
        threadId: null,
        bot: { thread: { id: "thread-1" } },
      })),
    },
    agentSkill: { findMany: vi.fn(async () => []) },
    $transaction: vi.fn(async (callback: (client: unknown) => Promise<unknown>) => callback(tx)),
  } as unknown as PrismaClient;
  const enqueue = vi.fn(async (_job: BackgroundJob) => undefined);
  return { deps: { prisma, jobs: { enqueue } }, tx, enqueue };
}

describe("routine system events", () => {
  it("starts a routine run that says the computer restarted, once per start", async () => {
    const { deps, tx, enqueue } = fixture();
    const computer = { id: "computer-1", startedAt };

    await fireComputerRestartedRoutines(deps, computer);
    await fireComputerRestartedRoutines(deps, computer);

    expect(tx.run.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        trigger: "routine",
        routineId: "routine-1",
        threadId: "thread-1",
        clientNonce: routineSystemEventNonce(
          "computer_restarted",
          "routine-1",
          `computer-1:${startedAt.getTime()}`,
        ),
      }),
      select: { id: true },
    });
    expect(tx.task.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        prompt: expect.stringMatching(/^Start the dev server again\.\n\nThis run started because/),
      }),
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("names the app whose connection stopped working", async () => {
    const { deps, tx } = fixture();
    await fireConnectorDisconnectedRoutines(
      deps,
      { id: "connection-1", spaceId: "space-1", userId: "user-1", displayName: "Work calendar" },
      "2026-12-02T08:00:00.000Z",
    );
    expect(tx.task.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ prompt: expect.stringContaining("Work calendar") }),
    });
  });

  it("starts nothing while an earlier run of the routine is still going", async () => {
    const { deps, tx, enqueue } = fixture({ going: { id: "run-0" } });
    await fireComputerRestartedRoutines(deps, { id: "computer-1", startedAt });
    expect(tx.run.create).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });
});
