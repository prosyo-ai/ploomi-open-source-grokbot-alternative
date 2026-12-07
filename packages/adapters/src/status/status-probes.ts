import type { JobPublisher, TransactionalEmailProvider } from "@ploomi/adapter-kit";
import { statusProbeJob } from "@ploomi/adapter-kit";
import type { ComponentState } from "@ploomi/contracts";
import { deadlineSignal, withAbort } from "@ploomi/core";
import type { PrismaClient, ProbeResult } from "@ploomi/db";
import { lastStatusCheck, recordStatusChecks, STATUS_PROBE_INTERVAL_MS } from "@ploomi/db";
import { bestEffort, getLogger } from "@ploomi/logging";
import type { SandboxProviderOptions } from "../computers/computer-provider-descriptor.js";
import { computerProviders, isKnownSandboxKind } from "../computers/computer-providers.js";

const PROBE_TIMEOUT_MS = 10_000;
/** A check that answers slower than this shows the component as degraded. */
const SLOW_MS = 3_000;
/** A mail server sees a login each time, so email is checked less often than the rest. */
const EMAIL_INTERVAL_MS = 10 * 60_000;
/** Due jobs left waiting this long mean the queue is falling behind. */
const OVERDUE_MINUTES = 5;
const OVERDUE_JOBS_DEGRADED = 25;

export interface StatusProbeDeps {
  prisma: PrismaClient;
  /** The public web address: the app and its API are checked the way people reach them. */
  webOrigin: string;
  email?: Pick<TransactionalEmailProvider, "verify">;
  /** The deployment's computer provider's own health check, when it declares one. */
  computers?: (signal: AbortSignal) => Promise<void>;
  fetch?: typeof fetch;
  now?: () => Date;
}

/** The computer provider's health check, or undefined when the provider declares none. */
export function sandboxHealthCheck(
  kind: string,
  options: SandboxProviderOptions,
): ((signal: AbortSignal) => Promise<void>) | undefined {
  if (!isKnownSandboxKind(kind)) return undefined;
  const check = computerProviders[kind].checkHealth;
  return check && ((signal) => check(options, signal));
}

async function timed(
  component: ProbeResult["component"],
  check: (signal: AbortSignal) => Promise<unknown>,
  rate: (latencyMs: number, result: unknown) => ComponentState = (latencyMs) =>
    latencyMs > SLOW_MS ? "degraded" : "operational",
): Promise<ProbeResult> {
  const started = performance.now();
  const signal = deadlineSignal(PROBE_TIMEOUT_MS);
  try {
    const result = await withAbort(check(signal), signal, "Status check timed out");
    const latencyMs = Math.round(performance.now() - started);
    return { component, state: rate(latencyMs, result), latencyMs };
  } catch (error) {
    getLogger().warn("status.probe.failed", {
      "status.component": component,
      "error.message": error instanceof Error ? error.message : String(error),
    });
    return { component, state: "outage", latencyMs: Math.round(performance.now() - started) };
  }
}

function httpCheck(fetchImpl: typeof fetch, url: URL) {
  return async (signal: AbortSignal) => {
    const response = await fetchImpl(url, { signal, redirect: "manual" });
    await response.body?.cancel();
    if (response.status >= 400) throw new Error(`${url.pathname} answered ${response.status}`);
  };
}

/** One round of checks. Email is checked at most every ten minutes and left out in between. */
export async function runStatusProbes(deps: StatusProbeDeps): Promise<ProbeResult[]> {
  const now = deps.now?.() ?? new Date();
  const fetchImpl = deps.fetch ?? fetch;
  const lastEmail = deps.email?.verify ? await lastStatusCheck(deps.prisma, "email") : null;
  const verifyEmail =
    deps.email?.verify &&
    (!lastEmail || now.getTime() - lastEmail.getTime() >= EMAIL_INTERVAL_MS - 5_000)
      ? deps.email.verify.bind(deps.email)
      : undefined;
  const checks = [
    timed("web", httpCheck(fetchImpl, new URL("/", deps.webOrigin))),
    timed("api", httpCheck(fetchImpl, new URL("/health", deps.webOrigin))),
    timed("database", () => deps.prisma.$queryRaw`SELECT 1`),
    // This check runs as a job, so jobs run; a backlog of overdue ones still means trouble.
    timed(
      "jobs",
      () =>
        deps.prisma.$queryRaw<Array<{ overdue: number }>>`
          SELECT count(*)::int AS overdue FROM graphile_worker._private_jobs
          WHERE locked_at IS NULL AND attempts < max_attempts
            AND run_at < now() - make_interval(mins => ${OVERDUE_MINUTES})`,
      (_latency, rows) =>
        ((rows as Array<{ overdue: number }>)[0]?.overdue ?? 0) > OVERDUE_JOBS_DEGRADED
          ? "degraded"
          : "operational",
    ),
    ...(verifyEmail ? [timed("email", () => verifyEmail())] : []),
    ...(deps.computers ? [timed("computers", deps.computers)] : []),
  ];
  return Promise.all(checks);
}

/**
 * The `status.probe` job: checks and records one round, then schedules the next a minute on.
 * A failed round is logged and skipped; only failing to schedule the next fails the job, so the
 * queue retries it.
 */
export function statusProbeJobHandler(
  deps: StatusProbeDeps & {
    jobs: Pick<JobPublisher, "enqueue">;
  },
) {
  return async (): Promise<void> => {
    await bestEffort(
      "status probes",
      (async () => {
        const now = deps.now?.() ?? new Date();
        await recordStatusChecks(
          deps.prisma,
          await runStatusProbes({ ...deps, now: () => now }),
          now,
        );
      })(),
    );
    await deps.jobs.enqueue(
      statusProbeJob(new Date((deps.now?.() ?? new Date()).getTime() + STATUS_PROBE_INTERVAL_MS)),
    );
  };
}
