import { deadlineSignal, isRetryableError, parseRetryAfter, retry } from "@ploomi/core";
import type { DirectoryListing } from "./directory-merge.js";

/** Where a source's last sync left off. */
export type DirectorySyncState = {
  etag: string | null;
  lastModified: string | null;
  /** When the last sync that read this source started; changes are asked for since then. */
  syncedFrom: Date | null;
  /** When the last sync that read the whole source started. */
  fullSyncAt: Date | null;
};

export type DirectoryFetch =
  /** Nothing changed since the state's sync. */
  | { kind: "unchanged" }
  /** Every listing the source has now; any other listing of it is gone. */
  | {
      kind: "full";
      listings: DirectoryListing[];
      etag?: string | null;
      lastModified?: string | null;
    }
  /** Listings added or changed since the state's sync, and the external ids removed. */
  | { kind: "changes"; listings: DirectoryListing[]; removed: string[] };

/** A public directory of apps and tools that anyone may fetch and show. */
export interface ConnectorDirectorySource {
  readonly id: string;
  /** How the directory names itself, for attribution. */
  readonly label: string;
  readonly homepage: string;
  fetch(state: DirectorySyncState, signal: AbortSignal): Promise<DirectoryFetch>;
}

export class DirectoryFetchError extends Error {
  override readonly name = "DirectoryFetchError";
  constructor(
    readonly status: number,
    readonly retryAfterMs?: number,
  ) {
    super(`Directory answered HTTP ${status}`);
  }
}

export class DirectoryTooLargeError extends Error {
  override readonly name = "DirectoryTooLargeError";
  constructor() {
    super("Directory response is too large");
  }
}

const PAGE_TIMEOUT_MS = 60_000;

/**
 * GETs one JSON document from a directory, trying a failed request again a few times. Answers
 * `undefined` for 304 Not Modified. Bodies past `maxBytes` are refused: the hosts are fixed, but
 * nothing else bounds what they send.
 */
export async function readDirectoryJson(
  url: string | URL,
  options: {
    signal: AbortSignal;
    maxBytes: number;
    headers?: Record<string, string>;
    fetch?: typeof globalThis.fetch;
  },
): Promise<{ body: unknown; headers: Headers } | undefined> {
  return retry(
    async () => {
      const response = await (options.fetch ?? globalThis.fetch)(url, {
        headers: { accept: "application/json", ...options.headers },
        signal: deadlineSignal(PAGE_TIMEOUT_MS, options.signal),
      });
      if (response.status === 304) {
        await response.body?.cancel();
        return undefined;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new DirectoryFetchError(
          response.status,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }
      const text = await boundedText(response, options.maxBytes);
      return { body: JSON.parse(text) as unknown, headers: response.headers };
    },
    {
      attempts: 4,
      signal: options.signal,
      retryable: (error) =>
        error instanceof DirectoryFetchError
          ? isRetryableError(error)
          : !(error instanceof SyntaxError || error instanceof DirectoryTooLargeError),
    },
  );
}

async function boundedText(response: Response, maxBytes: number): Promise<string> {
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw new DirectoryTooLargeError();
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new DirectoryTooLargeError();
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** A short single-line string, or null. */
export function directoryText(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

/** An https URL without credentials, or null. */
export function directoryHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
