import type { JobPublisher, TransactionalEmailProvider } from "@ploomi/adapter-kit";
import { statusProbeJob } from "@ploomi/adapter-kit";
import type { SandboxProviderOptions } from "@ploomi/adapters";
import {
  configuredEmailProvider,
  emailProviderConfigFromEnv,
  sandboxHealthCheck,
  statusProbeJobHandler,
} from "@ploomi/adapters";
import type { PrismaClient } from "@ploomi/db";
import { bestEffort, getLogger } from "@ploomi/logging";

/** A worker that died mid-round left its probe job locked; past this the job is replaced. */
const ABANDONED_PROBE_MS = 10 * 60_000;

/** The status page's probe job. */
export function workerStatusProbe(input: {
  prisma: PrismaClient;
  jobs: Pick<JobPublisher, "enqueue">;
  webOrigin: string;
  sandboxProvider: string;
  sandboxOptions: SandboxProviderOptions;
}) {
  return statusProbeJobHandler({
    prisma: input.prisma,
    jobs: input.jobs,
    webOrigin: input.webOrigin,
    email: statusEmail(),
    computers: sandboxHealthCheck(input.sandboxProvider, input.sandboxOptions),
  });
}

/** Account mail settings the API already accepted; a setting it would refuse leaves email out. */
function statusEmail(): Pick<TransactionalEmailProvider, "verify"> | undefined {
  try {
    return configuredEmailProvider(emailProviderConfigFromEnv(process.env));
  } catch (error) {
    getLogger().warn("status.email_unconfigured", { error });
    return undefined;
  }
}

/** Starts the rounds, keeping one already scheduled unless its worker died holding it. */
export function scheduleStatusProbes(jobs: Pick<JobPublisher, "enqueue">) {
  return bestEffort(
    "schedule status probes",
    jobs.enqueue(
      statusProbeJob(new Date(), { lockedBefore: new Date(Date.now() - ABANDONED_PROBE_MS) }),
    ),
  );
}
