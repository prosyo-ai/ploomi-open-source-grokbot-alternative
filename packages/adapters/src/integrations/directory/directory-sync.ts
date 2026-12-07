import type {
  BackgroundJobPayloads,
  JobPublisher,
  ManagedConnectorProvider,
} from "@ploomi/adapter-kit";
import { connectorDirectorySyncJob } from "@ploomi/adapter-kit";
import type {
  ConnectorDirectoryListingRow,
  ConnectorDirectorySourceRow,
  PrismaClient,
} from "@ploomi/db";
import {
  LeaseHeldError,
  readConnectorDirectoryListings,
  readConnectorDirectorySources,
  replaceConnectorDirectory,
  withLease,
} from "@ploomi/db";
import { bestEffort, getLogger } from "@ploomi/logging";
import { apisGuruDirectory } from "../../providers/connector-directory/apis-guru/apis-guru-directory.js";
import { mcpRegistryDirectory } from "../../providers/connector-directory/mcp-registry/mcp-registry-directory.js";
import { cacheDirectoryLogos } from "./directory-logos.js";
import type { DirectoryListing } from "./directory-merge.js";
import { mergeDirectoryListings } from "./directory-merge.js";
import type { ConnectorDirectorySource, DirectorySyncState } from "./directory-source.js";

/** Every public directory this build can read, by id. */
const PUBLIC_SOURCES: Record<string, () => ConnectorDirectorySource> = {
  "mcp-registry": () => mcpRegistryDirectory(),
  "apis-guru": () => apisGuruDirectory(),
};

/**
 * The public directories `setting` names, comma separated. Unset reads all of them; "none" or an
 * empty value reads none, for a server that must not reach them.
 */
export function publicDirectorySources(setting: string | undefined): ConnectorDirectorySource[] {
  if (setting === undefined) return Object.values(PUBLIC_SOURCES).map((create) => create());
  const ids = setting
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id && id !== "none");
  const unknown = ids.filter((id) => !PUBLIC_SOURCES[id]);
  if (unknown.length) {
    throw new Error(
      `CONNECTOR_DIRECTORY_SOURCES names unknown directories: ${unknown.join(", ")}. Known: ${Object.keys(PUBLIC_SOURCES).join(", ")}`,
    );
  }
  return [...new Set(ids)].map((id) => PUBLIC_SOURCES[id]!());
}

/** A managed provider's app list as a directory source; its entries hide while it is not set up. */
function managedAppsSource(provider: ManagedConnectorProvider): ConnectorDirectorySource {
  const id = provider.describe().id;
  return {
    id,
    label: id,
    homepage: "",
    async fetch(_state, signal) {
      const apps = (await provider.listApps?.(signal)) ?? [];
      return {
        kind: "full",
        listings: apps.map(
          (app): DirectoryListing => ({
            sourceId: id,
            externalId: app.slug,
            name: app.name,
            description: app.description?.replace(/\s+/g, " ").trim().slice(0, 500) ?? "",
            website: null,
            logoUrl: app.logo?.startsWith("https://") ? app.logo : null,
            categories: app.categories ?? [],
            method: { kind: "managed", slug: app.slug },
            managed: true,
            vendorHost: null,
            productKey: null,
          }),
        ),
      };
    },
  };
}

export type ConnectorDirectorySyncDeps = {
  prisma: PrismaClient;
  /** The public directories to read; see `publicDirectorySources`. */
  sources: ConnectorDirectorySource[];
  /** The managed providers, read on every sync since an operator may set one up at any time. */
  managedProviders: () => ManagedConnectorProvider[];
  now?: () => Date;
  /** Test seams for the logo fetch. */
  logos?: Parameters<typeof cacheDirectoryLogos>[1];
};

/** Lets one sync run at a time across workers, and lapses soon after one dies. */
const SYNC_LEASE = { key: "connector-directory.sync", ttlMs: 5 * 60_000 };

/**
 * Reads every source, merges their listings into entries and replaces the stored directory with
 * them. A source that fails keeps its listings from the last sync and records why. Without
 * `syncSources` only logos are fetched. Answers whether logos are still waiting to be fetched;
 * nothing at all when another worker is already syncing.
 */
export async function syncConnectorDirectory(
  deps: ConnectorDirectorySyncDeps,
  options: { syncSources: boolean; signal?: AbortSignal },
): Promise<{ logosWaiting: boolean } | undefined> {
  try {
    return await withLease(
      deps.prisma,
      SYNC_LEASE.key,
      { ttlMs: SYNC_LEASE.ttlMs, signal: options.signal },
      async (lease) => {
        if (options.syncSources) await syncSources(deps, lease.signal);
        return cacheDirectoryLogos(deps.prisma, { ...deps.logos, signal: lease.signal });
      },
    );
  } catch (error) {
    if (error instanceof LeaseHeldError) return undefined;
    throw error;
  }
}

const SYNC_EVERY_MS = 24 * 60 * 60_000;
/** Logos still waiting are fetched in passes this far apart, so the backlog drains in hours. */
const LOGO_PASS_GAP_MS = 5 * 60_000;

/**
 * The `connector-directory.sync` job: one sync, then the next a day on, and a logo pass soon when
 * logos are still waiting. A failed sync fails the job, so the queue retries it.
 */
export function connectorDirectorySyncJobHandler(
  deps: ConnectorDirectorySyncDeps & { jobs: Pick<JobPublisher, "enqueue"> },
) {
  return async (payload: BackgroundJobPayloads["connector-directory.sync"]): Promise<void> => {
    const result = await syncConnectorDirectory(deps, { syncSources: !payload.logosOnly });
    const now = (deps.now?.() ?? new Date()).getTime();
    if (!payload.logosOnly) {
      await deps.jobs.enqueue(connectorDirectorySyncJob(new Date(now + SYNC_EVERY_MS)));
    }
    if (result?.logosWaiting) {
      await deps.jobs.enqueue(
        connectorDirectorySyncJob(new Date(now + LOGO_PASS_GAP_MS), { logosOnly: true }),
      );
    }
  };
}

/**
 * Syncs soon after a worker starts, so a new deployment or a provider set up since the last sync
 * shows without waiting a day. Sources answer unchanged or with their changes, so it is cheap.
 */
export function scheduleConnectorDirectorySync(jobs: Pick<JobPublisher, "enqueue">) {
  return bestEffort(
    "schedule the connector directory sync",
    jobs.enqueue(connectorDirectorySyncJob(new Date())),
  );
}

async function syncSources(deps: ConnectorDirectorySyncDeps, signal: AbortSignal) {
  const startedAt = deps.now?.() ?? new Date();
  const [storedSources, storedListings] = await Promise.all([
    readConnectorDirectorySources(deps.prisma),
    readConnectorDirectoryListings(deps.prisma),
  ]);
  const stored = new Map(storedSources.map((source) => [source.id, source]));
  const bySource = new Map<string, DirectoryListing[]>();
  for (const row of storedListings) {
    const listing = listingFromRow(row);
    const list = bySource.get(row.sourceId);
    if (list) list.push(listing);
    else bySource.set(row.sourceId, [listing]);
  }
  const sources = [
    ...deps.sources.map((source) => ({ source, managed: false })),
    ...deps
      .managedProviders()
      .filter((provider) => provider.listApps)
      .map((provider) => ({ source: managedAppsSource(provider), managed: true })),
  ];
  const records: ConnectorDirectorySourceRow[] = [];
  for (const { source, managed } of sources) {
    const previous = stored.get(source.id);
    const state: DirectorySyncState = {
      etag: previous?.etag ?? null,
      lastModified: previous?.lastModified ?? null,
      syncedFrom: previous?.syncedFrom ?? null,
      fullSyncAt: previous?.fullSyncAt ?? null,
    };
    const record: ConnectorDirectorySourceRow = {
      id: source.id,
      label: source.label,
      homepage: source.homepage || null,
      managed,
      ...state,
      listingCount: bySource.get(source.id)?.length ?? 0,
      error: null,
    };
    try {
      const result = await source.fetch(state, signal);
      if (result.kind === "full") {
        bySource.set(source.id, result.listings);
        record.etag = result.etag ?? null;
        record.lastModified = result.lastModified ?? null;
        record.fullSyncAt = startedAt;
      } else if (result.kind === "changes") {
        const changed = new Set([
          ...result.removed,
          ...result.listings.map((listing) => listing.externalId),
        ]);
        bySource.set(source.id, [
          ...(bySource.get(source.id) ?? []).filter((listing) => !changed.has(listing.externalId)),
          ...result.listings,
        ]);
      }
      record.syncedFrom = startedAt;
      record.listingCount = bySource.get(source.id)?.length ?? 0;
    } catch (error) {
      signal.throwIfAborted();
      getLogger().warn("connector_directory.source_failed", { source: source.id, error });
      record.error = error instanceof Error ? error.message.slice(0, 500) : "Sync failed";
    }
    records.push(record);
  }
  const active = new Set(records.map(({ id }) => id));
  const listings = [...bySource]
    .filter(([id]) => active.has(id))
    .flatMap(([, list]) => uniqueListings(list));
  const { entries, entryIds } = mergeDirectoryListings(listings);
  signal.throwIfAborted();
  await replaceConnectorDirectory(deps.prisma, {
    listings: listings.map((listing, index) => listingRow(listing, entryIds[index]!)),
    entries,
    sources: records,
  });
  getLogger().info("connector_directory.synced", {
    listings: listings.length,
    entries: entries.length,
    failed: records.filter(({ error }) => error).map(({ id }) => id),
  });
}

/** A source may list one id twice; the last listing wins, as an update would. */
function uniqueListings(listings: DirectoryListing[]): DirectoryListing[] {
  return [...new Map(listings.map((listing) => [listing.externalId, listing])).values()];
}

function listingRow(listing: DirectoryListing, entryId: string): ConnectorDirectoryListingRow {
  const { method } = listing;
  return {
    sourceId: listing.sourceId,
    externalId: listing.externalId,
    entryId,
    name: listing.name,
    description: listing.description,
    website: listing.website,
    logoUrl: listing.logoUrl,
    categories: listing.categories,
    kind: method.kind,
    endpoint: method.kind === "managed" ? method.slug : method.url,
    auth: method.kind === "mcp" ? method.auth : null,
    headerName: method.kind === "mcp" ? method.headerName : null,
    vendorHost: listing.vendorHost,
    productKey: listing.productKey,
  };
}

type StoredListing = Awaited<ReturnType<typeof readConnectorDirectoryListings>>[number];

function listingFromRow(row: StoredListing): DirectoryListing {
  return {
    sourceId: row.sourceId,
    externalId: row.externalId,
    name: row.name,
    description: row.description,
    website: row.website,
    logoUrl: row.logoUrl,
    categories: row.categories,
    method: directoryMethod(row),
    managed: row.kind === "managed",
    vendorHost: row.vendorHost,
    productKey: row.productKey,
  };
}

/** How a stored listing connects. */
export function directoryMethod(
  row: Pick<StoredListing, "kind" | "endpoint" | "auth" | "headerName">,
): DirectoryListing["method"] {
  if (row.kind === "managed") return { kind: "managed", slug: row.endpoint };
  if (row.kind === "openapi") return { kind: "openapi", url: row.endpoint };
  const auth =
    row.auth === "none" || row.auth === "bearer" || row.auth === "header" || row.auth === "oauth"
      ? row.auth
      : null;
  return { kind: "mcp", url: row.endpoint, auth, headerName: row.headerName };
}
