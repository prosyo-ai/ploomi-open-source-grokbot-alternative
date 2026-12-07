import type { PrismaClient } from "@ploomi/db";
import {
  auditEventRetentionDays,
  createRetentionPruner,
  pruneAuditEvents,
  runAsSystem,
} from "@ploomi/db";
import { getLogger } from "@ploomi/logging";

export interface AuditLogConfig {
  retentionDays: number;
}

export function auditLogConfig(env: NodeJS.ProcessEnv = process.env): AuditLogConfig {
  return { retentionDays: auditEventRetentionDays(env) };
}

/** Prunes audit events past retention, for the elected reconciler's tick. */
export function createAuditLogReconciler(
  prisma: Pick<PrismaClient, "auditEvent">,
  config: AuditLogConfig,
  options: { now?: () => Date; intervalMs?: number } = {},
): () => Promise<void> {
  const prune = createRetentionPruner(
    "audit.event",
    (at) =>
      runAsSystem("prune the audit log", () => pruneAuditEvents(prisma, config.retentionDays, at)),
    { now: options.now, intervalMs: options.intervalMs },
  );
  return async () => {
    await prune().catch((error: unknown) =>
      getLogger().error("audit.event.reconcile_failed", error),
    );
  };
}
