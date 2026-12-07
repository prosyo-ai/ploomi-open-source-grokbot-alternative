// Operator-only: admin.js <command> [--json]. Runs with shell access to the server; it opens no listener.
import {
  contentKeyProviderFromEnv,
  createSecretStore,
  PostgresRealtimeFanout,
  unwrapEnvFromKeyManager,
  withSecretPersistence,
} from "@ploomi/adapters";
import { ClientError } from "@ploomi/core";
import {
  createDb,
  installAuditEventStore,
  installSecurityEventStore,
  runAsSystem,
} from "@ploomi/db";
import { loadEnv } from "../env.js";
import type { AdminContext, AdminResult } from "./admin/admin-command.js";
import { AdminCommandError } from "./admin/admin-command.js";
import { ADMIN_USAGE, formatAdminResult, parseAdminArgs } from "./admin/commands.js";

const invocation = parseAdminArgs(process.argv.slice(2));
if (!invocation) {
  process.stderr.write(ADMIN_USAGE);
  process.exit(2);
}

await unwrapEnvFromKeyManager();
await runOnServer(invocation.run, invocation.json);

async function runOnServer(run: (context: AdminContext) => Promise<AdminResult>, json: boolean) {
  const env = loadEnv();
  const db = createDb(env.databaseUrl, {
    keyProvider: contentKeyProviderFromEnv(),
    encryptContent: env.contentEncryption,
  });
  const secrets = createSecretStore(env.encryptionKey);
  await secrets.start();
  const prisma = withSecretPersistence(db.prisma, secrets);
  installSecurityEventStore(prisma);
  installAuditEventStore(prisma);
  const realtime = new PostgresRealtimeFanout({
    connectionString: env.realtimeDatabaseUrl,
    publisher: db.pool,
  });
  try {
    await report(
      runAsSystem("run an operator admin command", () =>
        run({
          prisma,
          secrets,
          env,
          pool: db.pool,
          realtime,
          apiUrl: env.apiUrl,
          inboundOrigin: env.publishedInboundOrigin,
          signal: new AbortController().signal,
        }),
      ),
      json,
    );
  } finally {
    await realtime.close();
    await secrets.close();
    await db.prisma.$disconnect();
    await db.pool.end();
  }
}

/** Prints the result, or a refusal the operator can act on without a stack. */
async function report(result: Promise<AdminResult>, json: boolean) {
  try {
    process.stdout.write(formatAdminResult(await result, json));
  } catch (error) {
    if (!(error instanceof AdminCommandError || error instanceof ClientError)) throw error;
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
