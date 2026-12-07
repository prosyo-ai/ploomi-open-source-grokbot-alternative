import type { PrismaClient } from "@ploomi/db";
import { describe, expect, it } from "vitest";
import { resultHasEvidence, runVerification } from "./run-verification.js";

type Effect = { kind: string; result: unknown; status?: string };

/** Effects as the store returns them (completed unless set), leaving out excluded kinds. */
function effectsStore(effects: Effect[]) {
  return {
    externalEffect: {
      findMany: async ({ where }: { where: { kind: { notIn: string[] } } }) =>
        effects
          .filter((effect) => !where.kind.notIn.includes(effect.kind))
          .map((effect) => ({ status: "completed", ...effect })),
    },
  } as unknown as Pick<PrismaClient, "externalEffect">;
}

const created = { content: [{ type: "text", text: JSON.stringify({ id: "rec_42" }) }] };

describe("resultHasEvidence", () => {
  it.each([
    ["an id inside JSON a tool returned as text", created],
    ["a link", { html_url: "https://example.test/pull/7" }],
    ["a commit hash", { commitSha: "9fceb02" }],
    ["a written file's path", { ok: true, path: "reports/weekly.md" }],
  ])("finds %s", (_, result) => {
    expect(resultHasEvidence(result)).toBe(true);
  });

  it.each([
    ["a bare acknowledgement", { ok: true }],
    ["command output", { stdout: "Created record rec_42", stderr: "", code: 0 }],
    ["a screenshot's frame", { frameId: "frame-3", width: 1280 }],
    ["an empty id", { id: "" }],
  ])("finds nothing in %s", (_, result) => {
    expect(resultHasEvidence(result)).toBe(false);
  });
});

describe("runVerification", () => {
  it("verifies a run whose completed action named what it made", async () => {
    const prisma = effectsStore([{ kind: "records_create", result: created }]);
    await expect(runVerification(prisma, { id: "run-1", trigger: "user" })).resolves.toBe(
      "verified",
    );
  });

  it("does not count an action whose result failed", async () => {
    const prisma = effectsStore([
      { kind: "records_create", result: { error: "denied", id: "rec_42" } },
      { kind: "shell", result: { stdout: "", stderr: "", code: 1, path: "out.txt" } },
    ]);
    await expect(runVerification(prisma, { id: "run-1", trigger: "routine" })).resolves.toBe(
      "unverified",
    );
  });

  it("does not flag a routine that only read and reported back", async () => {
    const prisma = effectsStore([{ kind: "message_user", result: { ok: true, id: "msg-1" } }]);
    await expect(
      runVerification(prisma, { id: "run-1", trigger: "routine" }),
    ).resolves.toBeUndefined();
  });

  it("flags a routine whose action never completed", async () => {
    const prisma = effectsStore([{ kind: "records_create", result: null, status: "pending" }]);
    await expect(runVerification(prisma, { id: "run-1", trigger: "routine" })).resolves.toBe(
      "unverified",
    );
  });

  it("says nothing about a chat reply without evidence", async () => {
    await expect(
      runVerification(effectsStore([]), { id: "run-1", trigger: "user" }),
    ).resolves.toBeUndefined();
  });
});
