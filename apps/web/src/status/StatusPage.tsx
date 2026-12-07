import { Trans, useLingui } from "@lingui/react/macro";
import type {
  ComponentState,
  DayState,
  PublicStatus,
  PublicStatusComponent,
  StatusComponentId,
} from "@ploomi/contracts";
import { PublicStatusSchema } from "@ploomi/contracts";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useEventListener } from "../lib/use-event-listener";

const STATUS_URL = "/api/status";

const DAY_COLOR: Record<DayState, string> = {
  operational: "bg-success",
  degraded: "bg-warning",
  outage: "bg-destructive",
  none: "bg-muted",
};

const STATE_TONE: Record<ComponentState, { icon: typeof CircleCheck; color: string }> = {
  operational: { icon: CircleCheck, color: "text-success" },
  degraded: { icon: TriangleAlert, color: "text-warning" },
  outage: { icon: CircleAlert, color: "text-destructive" },
};

/** What the status page calls each part of the service. */
function useComponentNames(): Record<StatusComponentId, string> {
  const { t } = useLingui();
  return {
    web: t`Web app`,
    api: t`API`,
    database: t`Database`,
    jobs: t`Background jobs`,
    email: t`Email`,
    computers: t`Bot computers`,
  };
}

/**
 * Reads the status once, then again whenever the page comes back into view, so a reader who
 * returns to the tab sees what changed.
 */
function usePublicStatus() {
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useCallback(async () => {
    try {
      const response = await fetch(STATUS_URL, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`Status answered ${response.status}`);
      setStatus(PublicStatusSchema.parse(await response.json()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void read();
  }, [read]);
  useEventListener(document, "visibilitychange", () => {
    if (document.visibilityState === "visible") void read();
  });
  return { status, failed };
}

export function StatusPage() {
  const { t } = useLingui();
  const { status, failed } = usePublicStatus();
  const headline: Record<ComponentState, string> = {
    operational: t`All systems operational`,
    degraded: t`Some systems are degraded`,
    outage: t`Some systems are down`,
  };
  return (
    <div className="min-h-full bg-background text-foreground">
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
        <header className="flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="size-8 rounded-lg" />
          <h1 className="text-heading2 font-medium">
            <Trans>Ploomi status</Trans>
          </h1>
        </header>
        {status ? (
          <>
            <Overall
              state={status.state}
              label={headline[status.state]}
              updatedAt={status.updatedAt}
            />
            <section
              aria-label={t`Components`}
              className="divide-y divide-border rounded-xl border border-border"
            >
              {status.components.map((component) => (
                <Component key={component.id} component={component} />
              ))}
              <div className="flex justify-between px-4 py-2 text-caption text-muted-foreground">
                <span>
                  <Trans>90 days ago</Trans>
                </span>
                <span>
                  <Trans>Today</Trans>
                </span>
              </div>
            </section>
          </>
        ) : failed ? (
          <p role="alert" className="text-body text-destructive">
            <Trans>The status could not be loaded. Try again in a moment.</Trans>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Overall({
  state,
  label,
  updatedAt,
}: {
  state: ComponentState;
  label: string;
  updatedAt: string | null;
}) {
  const { i18n } = useLingui();
  const { icon: Icon, color } = STATE_TONE[state];
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4">
      <Icon aria-hidden className={`size-5 shrink-0 ${color}`} strokeWidth={1.75} />
      <div className="min-w-0 flex-1 text-body-lg font-medium">{label}</div>
      {updatedAt ? (
        <div className="text-body-sm text-muted-foreground">
          <Trans>Checked {i18n.date(new Date(updatedAt), { timeStyle: "short" })}</Trans>
        </div>
      ) : null}
    </div>
  );
}

function Component({ component }: { component: PublicStatusComponent }) {
  const { t, i18n } = useLingui();
  const names = useComponentNames();
  const states: Record<ComponentState, string> = {
    operational: t`Operational`,
    degraded: t`Degraded`,
    outage: t`Outage`,
  };
  const { color } = STATE_TONE[component.state];
  const percent = (share: number) =>
    i18n.number(share, { style: "percent", maximumFractionDigits: 2 });
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-center gap-3 text-body">
        <span className="flex-1 font-medium">{names[component.id]}</span>
        {component.uptime === null ? null : (
          <span className="text-body-sm text-muted-foreground tabular-nums">
            {percent(component.uptime)}
          </span>
        )}
        <span className={`text-body-sm ${color}`}>{states[component.state]}</span>
      </div>
      <div className="flex h-8 gap-px" aria-hidden="true">
        {component.days.map((day) => (
          <span
            key={day.date}
            title={`${i18n.date(new Date(`${day.date}T12:00:00Z`), { dateStyle: "medium" })}${day.uptime === null ? "" : `: ${percent(day.uptime)}`}`}
            className={`min-w-0 flex-1 ${DAY_COLOR[day.state]}`}
          />
        ))}
      </div>
    </div>
  );
}
