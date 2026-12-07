import { Prisma } from "./client.js";

/**
 * Bounds every lock wait in the transaction, so a write stuck behind another lock fails and rolls
 * back instead of waiting behind it.
 */
export async function boundLockWaits(tx: Prisma.TransactionClient): Promise<void> {
  // Row locks on these tables last milliseconds; 2s stays below Prisma's 5s transaction
  // timeout, which ends the transaction without cancelling a statement still waiting.
  await tx.$executeRaw(Prisma.sql`SET LOCAL lock_timeout = '2s'`);
}

/** Whether `error` is a lock wait that ran past the bound `boundLockWaits` sets. */
export function isLockTimeout(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const meta = error.meta as { driverAdapterError?: { cause?: { originalCode?: string } } };
  return meta?.driverAdapterError?.cause?.originalCode === "55P03";
}
