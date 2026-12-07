import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useSettledText } from "@ploomi/chat-ui/hooks";
import type { ConnectorDirectoryEntry, ConnectorDirectorySource } from "@ploomi/contracts";
import type { DirectoryManagedMethod, DirectorySourceMethod } from "@ploomi/core";
import { directoryEntryMethods } from "@ploomi/core";
import { directoryCategoryLabel } from "@ploomi/i18n/plugin-catalog";
import { Badge, Button, Input, SectionHeading, Spinner } from "@ploomi/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { PluginLogo, PluginRow } from "../../components/integrations/plugin-marketplace";
import { useSpaceQueries } from "../../lib/query/query";
import { ViewTitle } from "./parts";

/** What choosing a way to connect does; each opens the flow that adds that kind of source. */
export type DirectoryActions = {
  onConnectManaged: (method: DirectoryManagedMethod) => void;
  onAddSource: (entry: ConnectorDirectoryEntry, method: DirectorySourceMethod) => void;
};

/** One page of the connector directory. */
export function useDirectoryPage(
  input: { query: string; category?: string | null; cursor?: number; limit?: number },
  enabled = true,
) {
  const queries = useSpaceQueries();
  return useQuery({
    ...queries.capabilities.directorySearch.queryOptions({
      input: {
        query: input.query.trim(),
        category: input.category ?? undefined,
        cursor: input.cursor ?? 0,
        limit: input.limit,
      },
    }),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Every app in the connector directory: search, categories, pages, and an app's ways to connect. */
export function DirectoryView({
  initialQuery,
  onBack,
  actions,
}: {
  initialQuery: string;
  onBack: () => void;
  actions: DirectoryActions;
}) {
  const { t } = useLingui();
  const [input, setInput] = useState(initialQuery);
  const query = useSettledText(input);
  const [category, setCategory] = useState<string | null>(null);
  const [cursors, setCursors] = useState<number[]>([0]);
  const [selected, setSelected] = useState<ConnectorDirectoryEntry | null>(null);
  const first = useDirectoryPage({ query, category });
  const sources = first.data?.sources ?? [];

  if (selected) {
    return (
      <DirectoryEntryDetail
        entry={selected}
        sources={sources}
        actions={actions}
        onBack={() => setSelected(null)}
      />
    );
  }

  const restart = () => setCursors([0]);
  return (
    <div className="space-y-5">
      <ViewTitle title={<Trans>All apps</Trans>} onBack={onBack} />
      <Input
        value={input}
        onChange={(event) => {
          setInput(event.target.value);
          restart();
        }}
        aria-label={t`Search all apps`}
        placeholder={t`Search all apps`}
        size="xl"
      />
      {first.data?.categories.length ? (
        <div className="flex flex-wrap gap-2" data-testid="directory-categories">
          {[null, ...first.data.categories.map(({ id }) => id)].map((id) => (
            <Button
              key={id ?? "all"}
              type="button"
              variant={category === id ? "default" : "secondary"}
              aria-pressed={category === id}
              className="rounded-full px-3.5 text-body-sm"
              onClick={() => {
                setCategory(id);
                restart();
              }}
            >
              {id ? directoryCategoryLabel(id) : <Trans>All</Trans>}
            </Button>
          ))}
        </div>
      ) : null}
      {first.data ? (
        <p className="px-2.5 text-body-sm text-muted-foreground" role="status">
          <Plural value={first.data.total} one="# app" other="# apps" />
        </p>
      ) : null}
      {first.isError ? (
        <div role="alert" className="flex items-center gap-3 text-body text-muted-foreground">
          <Trans>Could not load apps.</Trans>
          <Button variant="outline" size="sm" onClick={() => void first.refetch()}>
            <Trans>Retry</Trans>
          </Button>
        </div>
      ) : null}
      <div data-testid="directory-results" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cursors.map((cursor, index) => (
          <DirectoryPageRows
            key={cursor}
            query={query}
            category={category}
            cursor={cursor}
            last={index === cursors.length - 1}
            onOpen={setSelected}
            onMore={(next) => setCursors((current) => [...current, next])}
          />
        ))}
      </div>
      <DirectoryAttribution sources={sources} />
    </div>
  );
}

function DirectoryPageRows({
  query,
  category,
  cursor,
  last,
  onOpen,
  onMore,
}: {
  query: string;
  category: string | null;
  cursor: number;
  last: boolean;
  onOpen: (entry: ConnectorDirectoryEntry) => void;
  onMore: (cursor: number) => void;
}) {
  const { t } = useLingui();
  const page = useDirectoryPage({ query, category, cursor });
  const next = page.data?.nextCursor;
  if (page.isPending) {
    return (
      <div className="col-span-full grid place-items-center py-6">
        <Spinner className="size-5 text-muted-foreground" aria-label={t`Loading apps…`} />
      </div>
    );
  }
  return (
    <>
      {page.data?.entries.map((entry) => (
        <PluginRow
          key={entry.id}
          name={entry.name}
          description={entry.description}
          logo={entry.logo}
          installed={false}
          onOpen={() => onOpen(entry)}
        />
      ))}
      {last && typeof next === "number" ? (
        <div className="col-span-full mt-2 flex justify-center">
          <Button type="button" variant="secondary" size="sm" onClick={() => onMore(next)}>
            <Trans>Show more</Trans>
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** An app's page: what it is, and each way to connect it. */
export function DirectoryEntryDetail({
  entry,
  sources,
  actions,
  onBack,
}: {
  entry: ConnectorDirectoryEntry;
  sources: ConnectorDirectorySource[];
  actions: DirectoryActions;
  onBack: () => void;
}) {
  const { managed, sources: added } = directoryEntryMethods(entry);
  const listedIn = sources.filter(({ id }) => added.some((method) => method.sourceId === id));
  return (
    <div data-testid="directory-entry" className="space-y-5">
      <ViewTitle title={entry.name} onBack={onBack} />
      <div className="flex items-start gap-3 px-2.5">
        <PluginLogo name={entry.name} logo={entry.logo} large />
        <div className="min-w-0 flex-1 space-y-1">
          {entry.description ? (
            <p className="text-body text-foreground">{entry.description}</p>
          ) : null}
          {entry.website ? (
            <a
              href={entry.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-body-sm text-muted-foreground hover:text-foreground"
            >
              {new URL(entry.website).host}
              <ArrowUpRight size={14} />
            </a>
          ) : null}
        </div>
      </div>
      <div className="space-y-2">
        {managed ? (
          <div className="flex items-center gap-3 rounded-xl px-2.5 py-2">
            <span className="min-w-0 flex-1 text-body text-foreground">
              <Trans>Sign in with your account</Trans>
            </span>
            <Button type="button" size="sm" onClick={() => actions.onConnectManaged(managed)}>
              <Trans>Connect</Trans>
            </Button>
          </div>
        ) : null}
        {added.map((method) => (
          <div
            key={`${method.kind}:${method.url}`}
            className="flex items-center gap-3 rounded-xl px-2.5 py-2"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-body text-foreground">
                {method.kind === "mcp" ? <Trans>MCP server</Trans> : "OpenAPI"}
                <Badge variant="outline">
                  <Trans>Unverified</Trans>
                </Badge>
              </span>
              <span className="block truncate text-body-sm text-muted-foreground">
                {new URL(method.url).host}
              </span>
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => actions.onAddSource(entry, method)}
            >
              <Trans>Add</Trans>
            </Button>
          </div>
        ))}
      </div>
      {listedIn.length ? <DirectoryAttribution sources={listedIn} /> : null}
    </div>
  );
}

/** Names the public directories the listings come from, as their terms ask. */
function DirectoryAttribution({ sources }: { sources: ConnectorDirectorySource[] }) {
  if (!sources.length) return null;
  return (
    <p className="px-2.5 text-body-sm text-muted-foreground">
      <Trans>Listed in</Trans>{" "}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index ? ", " : null}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noreferrer" className="hover:text-foreground">
              {source.label}
            </a>
          ) : (
            source.label
          )}
        </span>
      ))}
    </p>
  );
}

/** The browse page's way into the directory, with how many apps it holds. */
export function DirectoryEntryPoint({
  query,
  onOpen,
}: {
  query: string;
  onOpen: (query: string) => void;
}) {
  const settled = useSettledText(query);
  const page = useDirectoryPage({ query: settled, limit: 1 });
  if (!page.data?.total) return null;
  const total = page.data.total;
  return (
    <section data-testid="directory-entry-point" className="mt-8">
      <SectionHeading as="h2" className="mb-2 px-2.5">
        <Trans>All apps</Trans>
      </SectionHeading>
      <Button type="button" variant="outline" size="sm" onClick={() => onOpen(settled)}>
        {settled.trim() ? (
          <Plural value={total} one="See # match" other="See all # matches" />
        ) : (
          <Plural value={total} one="Browse # app" other="Browse all # apps" />
        )}
      </Button>
    </section>
  );
}
