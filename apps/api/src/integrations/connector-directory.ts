import type { ManagedConnectorProvider } from "@ploomi/adapter-kit";
import { directoryMethod } from "@ploomi/adapters";
import type { ConnectorDirectoryMethod, ConnectorDirectoryPage } from "@ploomi/contracts";
import { CONNECTOR_DIRECTORY_MAX_OFFSET } from "@ploomi/contracts";
import type { PrismaClient } from "@ploomi/db";
import { readConnectorDirectorySources, searchConnectorDirectory } from "@ploomi/db";

/** Which managed providers this build has, and whether the operator set each up. */
type ProviderSettings = {
  has(id: string): boolean;
  configured(id: string): Promise<boolean>;
};

/**
 * One page of the connector directory. A managed provider's apps show only while the operator has
 * it set up; everything from a public directory is unverified.
 */
export async function connectorDirectoryPage(
  deps: {
    prisma: PrismaClient;
    managedProviders: () => ManagedConnectorProvider[];
    integrationSettings?: ProviderSettings;
  },
  input: { query: string; category?: string; cursor: number; limit: number },
): Promise<ConnectorDirectoryPage> {
  const [sources, configured] = await Promise.all([
    readConnectorDirectorySources(deps.prisma),
    configuredManagedProviders(deps),
  ]);
  const hiddenSources = sources
    .filter((source) => source.managed && !configured.has(source.id))
    .map(({ id }) => id);
  const page = await searchConnectorDirectory(deps.prisma, {
    query: input.query,
    category: input.category,
    offset: input.cursor,
    limit: input.limit,
    hiddenSources,
    withCategories: input.cursor === 0,
  });
  const next = input.cursor + page.entries.length;
  return {
    total: page.total,
    entries: page.entries.map(({ listings, ...entry }) => ({
      ...entry,
      methods: listings.map((listing): ConnectorDirectoryMethod => {
        const method = directoryMethod(listing);
        return method.kind === "managed"
          ? { ...method, connectorId: listing.sourceId, sourceId: listing.sourceId, verified: true }
          : { ...method, sourceId: listing.sourceId, verified: false };
      }),
    })),
    nextCursor:
      page.entries.length === input.limit &&
      next < page.total &&
      next <= CONNECTOR_DIRECTORY_MAX_OFFSET
        ? next
        : null,
    categories: page.categories,
    sources: sources
      .filter((source) => !source.managed && source.listingCount > 0)
      .map((source) => ({
        id: source.id,
        label: source.label,
        url: source.homepage,
        syncedAt: source.syncedFrom?.toISOString() ?? null,
      })),
  };
}

async function configuredManagedProviders(deps: {
  managedProviders: () => ManagedConnectorProvider[];
  integrationSettings?: ProviderSettings;
}): Promise<Set<string>> {
  const ids = deps.managedProviders().map((provider) => provider.describe().id);
  const configured = await Promise.all(
    ids.map(async (id) =>
      !deps.integrationSettings?.has(id) || (await deps.integrationSettings.configured(id))
        ? id
        : undefined,
    ),
  );
  return new Set(configured.filter((id) => id !== undefined));
}
