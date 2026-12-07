import type { PrismaClient } from "@ploomi/db";
import { connectorDirectoryLogosToFetch, saveConnectorDirectoryLogo } from "@ploomi/db";
import { faviconDataUrl } from "../../web/favicon.js";
import { fetchSafeWebBytes } from "../../web/web-ssrf.js";

/** Logos one pass fetches; the rest wait for the next pass. */
const LOGOS_PER_PASS = 400;
const CONCURRENT_FETCHES = 6;
const LOGO_MAX_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 5_000;
/** A kept logo is fetched again after this, in case the app changed it. */
const LOGO_MAX_AGE_MS = 30 * 24 * 60 * 60_000;

/**
 * Fetches logos the directory shows but has not kept yet, the most useful entries' first. Each
 * goes through the SSRF-checked fetch and is redrawn as a small PNG, so clients only ever get
 * that image from this server. An address that gives no usable image is remembered as such until
 * it is due again. Answers whether more logos are waiting.
 */
export async function cacheDirectoryLogos(
  prisma: PrismaClient,
  options: {
    signal?: AbortSignal;
    fetch?: typeof globalThis.fetch;
    now?: () => Date;
    decode?: (bytes: Uint8Array) => Promise<string | null>;
    perPass?: number;
  } = {},
): Promise<{ logosWaiting: boolean }> {
  const now = options.now?.() ?? new Date();
  const perPass = options.perPass ?? LOGOS_PER_PASS;
  const urls = await connectorDirectoryLogosToFetch(prisma, {
    limit: perPass + 1,
    staleBefore: new Date(now.getTime() - LOGO_MAX_AGE_MS),
  });
  const queue = urls.slice(0, perPass);
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
      options.signal?.throwIfAborted();
      const image = await fetchSafeWebBytes(url, {
        fetch: options.fetch,
        signal: options.signal,
        timeoutMs: FETCH_TIMEOUT_MS,
        maxBytes: LOGO_MAX_BYTES,
        maxRedirects: 3,
        allowedPorts: [443],
        headers: { accept: "image/png,image/webp,image/jpeg,image/x-icon,image/*;q=0.8" },
      })
        .then((response) => (options.decode ?? faviconDataUrl)(response.body))
        .catch(() => {
          options.signal?.throwIfAborted();
          return null;
        });
      await saveConnectorDirectoryLogo(prisma, url, image, now);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENT_FETCHES }, worker));
  return { logosWaiting: urls.length > perPass };
}
