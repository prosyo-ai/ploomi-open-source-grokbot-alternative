import type { PublicStatus } from "@ploomi/contracts";
import { PUBLIC_STATUS_PATH } from "@ploomi/contracts";
import type { PrismaClient } from "@ploomi/db";
import { readPublicStatus } from "@ploomi/db";
import type { Hono } from "hono";

/** Readers of the status page share one read per instance for this long. */
const STATUS_CACHE_MS = 15_000;

let cachedStatus: { at: number; status: Promise<PublicStatus> } | undefined;

function publicStatus(prisma: PrismaClient): Promise<PublicStatus> {
  const now = Date.now();
  if (cachedStatus && now - cachedStatus.at < STATUS_CACHE_MS) return cachedStatus.status;
  const status = readPublicStatus(prisma, new Date(now));
  cachedStatus = { at: now, status };
  status.catch(() => {
    if (cachedStatus?.status === status) cachedStatus = undefined;
  });
  return status;
}

/** The status page's data: each component's health and uptime, with no account data. */
export function mountStatusRoute(app: Hono, deps: { prisma: PrismaClient }) {
  app.get(PUBLIC_STATUS_PATH, async (c) =>
    c.json(await publicStatus(deps.prisma), 200, { "cache-control": "public, max-age=15" }),
  );
}
