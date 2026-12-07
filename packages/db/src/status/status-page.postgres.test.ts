import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { readPublicStatus, recordStatusChecks } from "./status-page.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

describePostgres("status page (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const db = createDb(databaseUrl!);
    prisma = db.prisma;
    close = async () => {
      await db.prisma.$disconnect();
      await db.pool.end();
    };
  });

  // Each test file has its own copy of the database, so the status tables start out ours.
  beforeEach(async () => {
    await prisma.statusDay.deleteMany();
    await prisma.statusComponentCheck.deleteMany();
  });

  afterAll(async () => close?.());

  it("adds up each component's probes by day for the uptime bars", async () => {
    const first = new Date("2027-01-08T10:00:00Z");
    await recordStatusChecks(
      prisma,
      [
        { component: "web", state: "operational", latencyMs: 120 },
        { component: "jobs", state: "operational" },
      ],
      first,
    );
    await recordStatusChecks(
      prisma,
      [
        { component: "web", state: "outage" },
        { component: "jobs", state: "operational" },
      ],
      new Date(first.getTime() + 60_000),
    );
    const status = await readPublicStatus(prisma, new Date(first.getTime() + 90_000));
    expect(status.components.map((component) => component.id)).toEqual(["web", "jobs"]);
    const web = status.components[0]!;
    expect(web.state).toBe("outage");
    expect(web.uptime).toBe(0.5);
    expect(web.days).toHaveLength(90);
    expect(web.days.at(-1)).toEqual({ date: "2027-01-08", state: "outage", uptime: 0.5 });
    expect(web.days[0]).toEqual({ date: "2026-10-11", state: "none", uptime: null });
    expect(status.state).toBe("outage");
  });

  it("counts the minutes background jobs did not run as down", async () => {
    const before = new Date("2027-01-08T10:00:00Z");
    await recordStatusChecks(prisma, [{ component: "jobs", state: "operational" }], before);
    const after = new Date(before.getTime() + 11 * 60_000);
    await recordStatusChecks(prisma, [{ component: "jobs", state: "operational" }], after);
    const day = await prisma.statusDay.findUniqueOrThrow({
      where: { component_day: { component: "jobs", day: new Date("2027-01-08T00:00:00Z") } },
    });
    // One check each round, plus the ten that never ran in between.
    expect(day).toMatchObject({ checks: 12, down: 10, degraded: 0 });
  });
});
