import { Trans, useLingui } from "@lingui/react/macro";
import type { SkillDirectoryEntry } from "@ploomi/contracts";
import { findSkillByName } from "@ploomi/core";
import { directoryCategoryLabel } from "@ploomi/i18n/plugin-catalog";
import { Button, Spinner } from "@ploomi/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronLeft } from "lucide-react";
import { useState } from "react";
import { useSave, useSpaceQueries } from "../../lib/query/query";
import { errorText } from "../../lib/query/user-error";
import { Notice } from "../Notice";
import { PluginRow } from "./plugin-marketplace";

const NO_SKILLS: Array<{ name: string }> = [];

/** One page of the skill directory for a search. */
export function useSkillDirectoryPage(input: {
  query: string;
  category?: string | null;
  cursor?: number;
}) {
  const queries = useSpaceQueries();
  return useQuery({
    ...queries.skillDirectory.search.queryOptions({
      input: {
        query: input.query.trim(),
        category: input.category ?? undefined,
        cursor: input.cursor ?? 0,
      },
    }),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

function useOwnSkills() {
  const queries = useSpaceQueries();
  return useQuery(queries.agentSkills.list.queryOptions()).data ?? NO_SKILLS;
}

/** Skills in the directory for a search: categories and pages of skills. */
export function SkillDirectoryResults({
  query,
  onOpen,
}: {
  query: string;
  onOpen: (entry: SkillDirectoryEntry) => void;
}) {
  const { t } = useLingui();
  const [category, setCategory] = useState<string | null>(null);
  const [cursors, setCursors] = useState<number[]>([0]);
  const [shownFor, setShownFor] = useState(query);
  if (shownFor !== query) {
    setShownFor(query);
    setCursors([0]);
  }
  const first = useSkillDirectoryPage({ query, category });
  const categories = first.data?.categories ?? [];
  return (
    <div className="space-y-4">
      {categories.length > 1 || category ? (
        <div className="flex flex-wrap gap-2" data-testid="skill-directory-categories">
          {[null, ...categories.map(({ id }) => id)].map((id) => (
            <Button
              key={id ?? "all"}
              type="button"
              variant={category === id ? "default" : "secondary"}
              aria-pressed={category === id}
              className="rounded-full px-3.5 text-body-sm"
              onClick={() => {
                setCategory(id);
                setCursors([0]);
              }}
            >
              {id ? directoryCategoryLabel(id) : <Trans>All</Trans>}
            </Button>
          ))}
        </div>
      ) : null}
      {first.isError ? (
        <div role="alert" className="flex items-center gap-3 text-body text-muted-foreground">
          <Trans>Could not load skills.</Trans>
          <Button variant="outline" size="sm" onClick={() => void first.refetch()}>
            <Trans>Retry</Trans>
          </Button>
        </div>
      ) : null}
      <div data-testid="skill-directory" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cursors.map((cursor, index) => (
          <DirectoryPageRows
            key={cursor}
            query={query}
            category={category}
            cursor={cursor}
            last={index === cursors.length - 1}
            onOpen={onOpen}
            onMore={(next) => setCursors((current) => [...current, next])}
          />
        ))}
      </div>
      {first.isPending ? (
        <div className="grid place-items-center py-6">
          <Spinner className="size-5 text-muted-foreground" aria-label={t`Loading…`} />
        </div>
      ) : null}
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
  onOpen: (entry: SkillDirectoryEntry) => void;
  onMore: (cursor: number) => void;
}) {
  const skills = useOwnSkills();
  const page = useSkillDirectoryPage({ query, category, cursor });
  const next = page.data?.nextCursor;
  return (
    <>
      {page.data?.entries.map((entry) => (
        <PluginRow
          key={entry.id}
          name={entry.name}
          description={entry.description}
          installed={Boolean(findSkillByName(skills, entry.name))}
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

/** A directory skill's page: what it does, where it comes from, and adding it. */
export function DirectorySkillDetail({
  entry,
  onBack,
}: {
  entry: SkillDirectoryEntry;
  onBack: () => void;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const skill = useQuery(queries.skillDirectory.get.queryOptions({ input: { id: entry.id } }));
  // An account holds one skill of each name, so one already there means this one cannot be added.
  const added = Boolean(findSkillByName(useOwnSkills(), entry.name));
  const add = useSave({
    save: (_, rpc) => rpc.skillDirectory.add({ id: entry.id }),
    stale: [queries.agentSkills.key()],
  });
  return (
    <div data-testid="directory-skill" className="space-y-7">
      <div className="flex items-start gap-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="mt-1.5 -ms-2 text-muted-foreground"
          aria-label={t`Back`}
          onClick={onBack}
        >
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-heading2 font-semibold text-foreground">{entry.name}</h2>
          <p className="flex flex-wrap items-center gap-x-3 text-body text-muted-foreground">
            <a
              href={entry.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              {skill.data?.sourceLabel ?? <Trans>View source</Trans>}
              <ArrowUpRight size={14} />
            </a>
            <span>
              <Trans>{entry.license} license</Trans>
            </span>
          </p>
        </div>
        <Button
          size="lg"
          className="shrink-0 px-5"
          disabled={added || add.pending}
          onClick={() => add.run()}
        >
          {added ? (
            <>
              <Check data-icon="inline-start" />
              <Trans>Added</Trans>
            </>
          ) : add.pending ? (
            <Trans>Adding…</Trans>
          ) : (
            <Trans>Add</Trans>
          )}
        </Button>
      </div>
      {add.error ? (
        <Notice tone="error">{errorText(add.error, t`Could not add this skill`)}</Notice>
      ) : null}
      <p className="text-body-lg leading-6 text-muted-foreground">{entry.description}</p>
      {skill.data ? (
        <pre
          className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-muted/50 p-4 font-mono text-body-sm text-foreground"
          dir="auto"
        >
          {skill.data.content}
        </pre>
      ) : skill.isError ? (
        <div role="alert" className="flex items-center gap-3 text-body text-muted-foreground">
          <Trans>Could not load this skill.</Trans>
          <Button variant="outline" size="sm" onClick={() => void skill.refetch()}>
            <Trans>Retry</Trans>
          </Button>
        </div>
      ) : (
        <div className="grid place-items-center py-6">
          <Spinner className="size-5 text-muted-foreground" aria-label={t`Loading…`} />
        </div>
      )}
    </div>
  );
}
