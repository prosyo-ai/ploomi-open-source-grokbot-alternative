import type { PrismaClient } from "@ploomi/db";
import { describe, expect, it, vi } from "vitest";
import { runStatusProbes, statusProbeJobHandler } from "./status-probes.js";

const NOW = new Date("2027-01-08T12:00:00Z");

function fakePrisma(
  options: { overdue?: number; lastEmail?: Date | null; database?: boolean } = {},
) {
  return {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
      if (strings.join("").includes("graphile_worker")) return [{ overdue: options.overdue ?? 0 }];
      if (options.database === false) throw new Error("connection refused");
      return [{ "?column?": 1 }];
    }),
    statusComponentCheck: {
      findUnique: vi.fn(async () => (options.lastEmail ? { checkedAt: options.lastEmail } : null)),
    },
  } as unknown as PrismaClient;
}

const answers = (status: Record<string, number>) =>
  vi.fn(async (url: URL | string) => {
    const path = new URL(url).pathname;
    return new Response("", { status: status[path] ?? 200 });
  }) as unknown as typeof fetch;

const byComponent = (results: Awaited<ReturnType<typeof runStatusProbes>>) =>
  Object.fromEntries(results.map((result) => [result.component, result.state]));

describe("status probes", () => {
  it("checks the app and its API the way people reach them", async () => {
    const results = await runStatusProbes({
      prisma: fakePrisma(),
      webOrigin: "https://app.example.test",
      fetch: answers({ "/health": 502 }),
      now: () => NOW,
    });
    expect(byComponent(results)).toEqual({
      web: "operational",
      api: "outage",
      database: "operational",
      jobs: "operational",
    });
  });

  it("reports a database that does not answer and a queue that fell behind", async () => {
    const results = await runStatusProbes({
      prisma: fakePrisma({ database: false, overdue: 80 }),
      webOrigin: "https://app.example.test",
      fetch: answers({}),
      now: () => NOW,
    });
    expect(byComponent(results)).toMatchObject({ database: "outage", jobs: "degraded" });
  });

  it("checks email at most every ten minutes, and computers when they can be", async () => {
    const verify = vi.fn(async () => undefined);
    const base = {
      webOrigin: "https://app.example.test",
      fetch: answers({}),
      now: () => NOW,
      email: { verify },
      computers: vi.fn(async () => undefined),
    };
    const recent = await runStatusProbes({
      ...base,
      prisma: fakePrisma({ lastEmail: new Date(NOW.getTime() - 60_000) }),
    });
    expect(byComponent(recent)).not.toHaveProperty("email");
    expect(byComponent(recent)).toMatchObject({ computers: "operational" });
    const due = await runStatusProbes({
      ...base,
      prisma: fakePrisma({ lastEmail: new Date(NOW.getTime() - 10 * 60_000) }),
    });
    expect(byComponent(due)).toMatchObject({ email: "operational" });
    expect(verify).toHaveBeenCalledOnce();
  });

  it("schedules the next round even when this one could not be recorded", async () => {
    const enqueue = vi.fn(async () => undefined);
    const prisma = fakePrisma();
    Object.assign(prisma, {
      $transaction: vi.fn(async () => Promise.reject(new Error("read-only"))),
    });
    await statusProbeJobHandler({
      prisma,
      jobs: { enqueue },
      webOrigin: "https://app.example.test",
      fetch: answers({}),
      now: () => NOW,
    })();
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "status.probe",
        replaceKey: "status.probe",
        availableAt: new Date(NOW.getTime() + 60_000),
      }),
    );
  });
});
