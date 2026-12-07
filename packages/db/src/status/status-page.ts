import type {
  ComponentState,
  DayState,
  PublicStatus,
  PublicStatusComponent,
  StatusComponentId,
} from "@ploomi/contracts";
import { ComponentStateSchema, STATUS_COMPONENTS, STATUS_HISTORY_DAYS } from "@ploomi/contracts";
import type { PrismaClient } from "../database/client.js";

const DAY_MS = 86_400_000;
/** How often the worker probes; a missed probe means background jobs were not running. */
export const STATUS_PROBE_INTERVAL_MS = 60_000;
/** Background jobs count as down once no probe has run for this long. */
export const STATUS_JOBS_STALE_MS = 5 * 60_000;
/** A day with more of its checks down than this share is shown as an outage. */
const OUTAGE_DAY_SHARE = 0.05;

export interface ProbeResult {
  component: StatusComponentId;
  state: ComponentState;
  latencyMs?: number;
}

export interface DayCounts {
  checks: number;
  degraded: number;
  down: number;
}

const SEVERITY: Record<ComponentState, number> = { operational: 0, degraded: 1, outage: 2 };

export function worstState(states: Iterable<ComponentState>): ComponentState {
  let worst: ComponentState = "operational";
  for (const state of states) if (SEVERITY[state] > SEVERITY[worst]) worst = state;
  return worst;
}

/** The colour of one day on a component's uptime bar. */
export function dayState(counts: DayCounts | undefined): DayState {
  if (!counts || counts.checks <= 0) return "none";
  if (counts.down / counts.checks > OUTAGE_DAY_SHARE) return "outage";
  if (counts.down > 0 || counts.degraded > 0) return "degraded";
  return "operational";
}

/** Share of checks that found the component up; a degraded check still counts as up. */
export function uptimeShare(rows: readonly DayCounts[]): number | null {
  let checks = 0;
  let down = 0;
  for (const row of rows) {
    checks += row.checks;
    down += row.down;
  }
  return checks > 0 ? Math.max(0, (checks - down) / checks) : null;
}

/**
 * Probes that should have run between the previous one and now, none of which did: background
 * jobs were not running for that long. Capped at a day, so a long-stopped worker cannot write an
 * unbounded count.
 */
export function missedProbes(previous: Date | null | undefined, now: Date): number {
  if (!previous) return 0;
  const missed = Math.floor((now.getTime() - previous.getTime()) / STATUS_PROBE_INTERVAL_MS) - 1;
  return Math.min(Math.max(missed, 0), DAY_MS / STATUS_PROBE_INTERVAL_MS);
}

/** `YYYY-MM-DD` in UTC for each of the `count` days ending today, oldest first. */
export function historyDays(now: Date, count = STATUS_HISTORY_DAYS): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: count }, (_, index) =>
    new Date(today - (count - 1 - index) * DAY_MS).toISOString().slice(0, 10),
  );
}

function utcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Saves one round of probes: each component's latest state, and its day's counts for the uptime
 * bars. `missed` adds probes that never ran as down checks of background jobs.
 */
export async function recordStatusChecks(
  prisma: PrismaClient,
  results: readonly ProbeResult[],
  now = new Date(),
): Promise<void> {
  const day = utcDay(now);
  const previousJobs = await prisma.statusComponentCheck.findUnique({
    where: { component: "jobs" },
    select: { checkedAt: true },
  });
  const missed = results.some((result) => result.component === "jobs")
    ? missedProbes(previousJobs?.checkedAt, now)
    : 0;
  await prisma.$transaction(async (tx) => {
    for (const result of results) {
      const extraDown = result.component === "jobs" ? missed : 0;
      const counts = {
        checks: 1 + extraDown,
        degraded: result.state === "degraded" ? 1 : 0,
        down: (result.state === "outage" ? 1 : 0) + extraDown,
      };
      await tx.statusComponentCheck.upsert({
        where: { component: result.component },
        create: {
          component: result.component,
          state: result.state,
          latencyMs: result.latencyMs ?? null,
          checkedAt: now,
        },
        update: { state: result.state, latencyMs: result.latencyMs ?? null, checkedAt: now },
      });
      await tx.statusDay.upsert({
        where: { component_day: { component: result.component, day } },
        create: { component: result.component, day, ...counts },
        update: {
          checks: { increment: counts.checks },
          degraded: { increment: counts.degraded },
          down: { increment: counts.down },
        },
      });
    }
  });
}

/** When a component was last probed, so a slow probe can run less often than the rest. */
export async function lastStatusCheck(
  prisma: PrismaClient,
  component: StatusComponentId,
): Promise<Date | null> {
  const row = await prisma.statusComponentCheck.findUnique({
    where: { component },
    select: { checkedAt: true },
  });
  return row?.checkedAt ?? null;
}

/** What a component's state is now: its latest probe, or an outage once jobs stop reporting. */
export function currentComponentState(
  component: StatusComponentId,
  check: { state: string; checkedAt: Date } | undefined,
  now: Date,
): ComponentState {
  const probed = ComponentStateSchema.catch("operational").parse(check?.state);
  const stale =
    component === "jobs" &&
    check !== undefined &&
    now.getTime() - check.checkedAt.getTime() > STATUS_JOBS_STALE_MS;
  return stale ? "outage" : probed;
}

/**
 * What the status page shows. A component appears once it has been probed, so a server without
 * email never lists it.
 */
export async function readPublicStatus(
  prisma: PrismaClient,
  now = new Date(),
): Promise<PublicStatus> {
  const days = historyDays(now);
  const [checks, dayRows] = await Promise.all([
    prisma.statusComponentCheck.findMany(),
    prisma.statusDay.findMany({ where: { day: { gte: new Date(`${days[0]}T00:00:00Z`) } } }),
  ]);
  const byComponent = new Map(checks.map((check) => [check.component, check]));
  const components: PublicStatusComponent[] = STATUS_COMPONENTS.filter((component) =>
    byComponent.has(component),
  ).map((component) => {
    const check = byComponent.get(component);
    const counts = new Map(
      dayRows
        .filter((row) => row.component === component)
        .map((row) => [row.day.toISOString().slice(0, 10), row]),
    );
    return {
      id: component,
      state: currentComponentState(component, check, now),
      checkedAt: check?.checkedAt.toISOString() ?? null,
      uptime: uptimeShare([...counts.values()]),
      days: days.map((date) => {
        const row = counts.get(date);
        return { date, state: dayState(row), uptime: row ? uptimeShare([row]) : null };
      }),
    };
  });
  const updatedAt = checks.reduce<Date | null>(
    (latest, check) => (!latest || check.checkedAt > latest ? check.checkedAt : latest),
    null,
  );
  return {
    state: worstState(components.map((component) => component.state)),
    updatedAt: updatedAt?.toISOString() ?? null,
    components,
  };
}
