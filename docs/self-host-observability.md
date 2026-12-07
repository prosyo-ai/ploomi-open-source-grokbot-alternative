# Logs and monitoring

Collect logs, errors and traces, and alert on security events.

## Logging

Backend services write structured logs to stdout. `LOG_LEVEL` is `debug`, `info`, `warn`, `error`,
or `off` (default `info`). Production defaults to `LOG_FORMAT=json`; development defaults to pretty
unless you set `json` or `pretty`.

Axiom is optional. Set both `AXIOM_TOKEN` and `AXIOM_DATASET` for ingest to one shared dataset.
Services set `service.name` (`ploomi-api`, `ploomi-worker`, `ploomi-sandbox-supervisor`). A partial Axiom config logs a one-time warning and stays off. `AXIOM_EDGE` is a
regional hostname; `AXIOM_EDGE_URL` must be https and wins when both are set.

## Computer usage events

Computer usage is recorded at several boundaries:

- `run.computer`: one record per execution attempt, including runs that never request a computer
  (`reason=none`). `reason` is `tool`, `takeover`, or `script` otherwise; `tool` is an allowlisted
  built-in name and `trigger` identifies user, routine, or other run sources. Deduplicate `run.id`
  when counting runs, because a run can have several attempts.
- `computer.requested`: the first computer use in an attempt, with its reason, tool, and trigger.
- `computer.provisioned`: completed setup, with `operation=create`, `resume`, or `reuse` and
  `durationMs`. A setup request can reuse an already-running computer without spending a start.
- `sandbox.start`: Boat's actual `create`, `resume`, and `recover` requests, including starts during
  preparation or after the provider expires a computer. `outcome=accepted` means the provider
  accepted the request, not that all later setup succeeded. `rate_limited` and `failed` are
  separate outcomes. Count accepted creates/resumes for start usage; recoveries are shown separately
  because their quota treatment depends on the provider.
- `computer.suspended`: successful idle or active-limit suspension, with the active duration.
- `sandbox.wait`: provider readiness and stop waits, with the sandbox id, state, hydration, snapshot
  status and timestamps, stop status and timestamps, and elapsed time. Unchanged polls produce no
  extra lines; advancing snapshot or stop attempt timestamps count as changes. An immediate
  success produces none. Giving up on a recovery or forcing a stop records the final observed
  state and elapsed time. Wait failures are warnings because background jobs may retry.
  A requested recovery or update that fails because its provider is unavailable or unresponsive
  reports a fixed failure reason with computer and bot correlation ids to the optional error
  collector; provider error text and cause chains are excluded from that report.
- `computer.maintenance_refused`: a recovery or update refused as busy, with its guard reason and
  the computer state and control reservation as last read. A refused conditional claim means
  the state may have changed, or an active run or execution lease prevented maintenance.
- `computer.checkpoint_skipped`: replacement continuing from the last saved workspace after
  a checkpoint failed or the old sandbox disappeared, with the action and last workspace save time.

These records use fixed metadata, opaque correlation IDs, durations, and booleans. They do not add
prompts, responses, filenames, file contents, command arguments, or credentials. Request/job trace
fields link non-run starts back to the API route or background job that initiated them. Axiom is
an additional sink for the same logs; these events need no extra keys when ingest is configured.

For example, substitute your own dataset in these APL queries:

```apl
['YOUR_DATASET']
| where message == 'sandbox.start'
| summarize requests=count() by provider, operation, outcome
```

```apl
['YOUR_DATASET']
| where message == 'computer.requested'
| summarize requests=count() by trigger, reason, tool
```

```apl
['YOUR_DATASET']
| where message == 'run.computer'
| summarize attempts=count(), withoutComputer=countif(reason == 'none') by trigger
```

Track accepted starts per hour/day, rate-limit refusals, first-use tools, and the proportion of
attempts needing no computer before tuning `SANDBOX_IDLE_MS`. Increasing the idle window reduces
resumes between nearby uses but increases billed runtime; changing it does not remove unnecessary
starts caused by tools. Provider rolling-window limits remain the source of truth for quota.

## Browser memory

On Boat computers, `computer.page_browser_health` records available and total guest VM memory
in bytes alongside the open tab count for the browser on the tool's display. Successful
`browser_navigate`, `browser_snapshot`, and `browser_act` calls report at most once per browser
per minute per process. A `computer.page_browser_failed` event includes the same measurements if
the helper returned them. A call that could not finish counting tabs reports memory alone. Older helpers
report failures without these measurements until the computer prepares the new helper.

Use `sandbox.provider_ref` to find the VM in the provider dashboard and `sandbox.id` to find
related Ploomi failures. The memory figures include the whole guest, so check the process list
when memory falls with the tab count steady. The samples cover page-tool activity.

For example, chart both series for an affected sandbox in Axiom:

```apl
['YOUR_DATASET']
| where message in ('computer.page_browser_health', 'computer.page_browser_failed')
| where ['sandbox.id'] == 'SANDBOX_ID'
| summarize availableBytes=min(['computer.memory.available_bytes']),
    openTabs=max(['browser.tabs']) by bin(_time, 1m)
```

For an alert, start by looking for sustained low available RAM across several sampled minutes
for the same sandbox. Keep the tab count as diagnostic context.

## Scheduled routines

`routine.paused_after_failures` records an automatic pause with `routine.id`,
`space.id`, `bot.id`, `routine.failure_count`, and a fixed `run.failure_kind`.
Alert on this event if an operator should review routines that need attention.

For routines that keep running, group `agent.tool.completed` events with
`tool.outcome=error` by `routine.id` and `tool`. Count distinct `run.id` values
in a short window so several retries inside one run do not look like a failing
schedule. Nonzero shell exits count as tool errors. Use `run.trigger` to compare
interactive and scheduled runs. A completed run can still have failed tool
calls, and repeated tool errors warrant investigation even when the run
finishes. These logs omit tool inputs, outputs, and error text.

## Error reporting

Error reporting to Sentry or a Sentry-compatible collector such as GlitchTip is optional:

- `SENTRY_DSN` reports backend `error` logs, with the exception chain, `service`, and request or job
  ids as tags. Uncaught exceptions are reported before exit.
- `SENTRY_BROWSER_DSN` reports web app errors. The browser reads it from `/api/monitoring/config` at
  startup and posts reports to `/api/monitoring/tunnel`; the API forwards only envelopes addressed
  to that DSN. Use a separate project from `SENTRY_DSN`.
- `SENTRY_ENVIRONMENT` names the deployment. `SENTRY_RELEASE` defaults to the image's `GIT_SHA`.

Desktop and mobile use the connected server's `SENTRY_BROWSER_DSN`. Electron sends crash metadata
without memory dumps. Mobile native reporting requires a rebuilt app; Expo Go is unsupported.
For readable mobile crash stacks, build with `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`,
and optional `SENTRY_URL` to upload symbols.

Neither SDK sends cookies, headers, request bodies, user identity, console output, or log context.
When `ANALYTICS_PSEUDONYM_SECRET` is set, reports carry a keyed hash of the signed-in user's id so
the collector can count affected users; the raw id, email and IP address are never sent, and the
browser receives its hash from the API. Generate the secret once (`openssl rand -hex 32`) and set
the same value on API and worker. Reporting is off without a DSN; an invalid DSN logs a warning
and stays off.

Compose passes these into the API, worker and supervisor. Computer containers do not receive them.

## Tracing

Set `OTEL_EXPORTER_OTLP_ENDPOINT` on the worker to enable optional OpenTelemetry traces
(for example, `http://otel-collector:4318`). The OTLP/HTTP exporter appends `/v1/traces`
to the base endpoint and honors standard `OTEL_EXPORTER_OTLP_HEADERS` (comma-separated
`key=value` pairs) and `OTEL_SERVICE_NAME` (default `ploomi-worker`). Compose workers
read these settings from `.env`. With an empty or unset endpoint, no tracing SDK loads
or initializes. Ploomi runs without a collector.

Traces contain a `ploomi.agent.run` span with `pi.ai.request` model-call spans and
`pi.agent.tool` steps, including duration, token usage, cost when known, and success/error
status. Each span carries `ploomi.bot.id`, `ploomi.run.id`, and `ploomi.routine.id`
when the run belongs to a routine. Helper model calls inherit the same correlation.
Pi 0.87.1 exposes built-in telemetry through its newer harness; Ploomi’s legacy Agent
adapter maps its model and tool lifecycle through the same Pi telemetry contract.

Prompt, response, tool arguments and tool results are excluded by default.
`OTEL_CAPTURE_CONTENT=true` includes them: enable only with a trusted collector and
appropriate retention/access controls, since this content can contain secrets or personal
data. Unknown attributes and exception messages/stacks stay excluded. Export is batched,
best effort, and flushed when the worker shuts down; collector failures do not fail runs.

The standard `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` and `OTEL_EXPORTER_OTLP_TRACES_HEADERS` are
also passed through, for a collector that takes traces at a different address.

Traces are sent as JSON. For a collector that accepts only protobuf, set
`OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf`, or `OTEL_EXPORTER_OTLP_TRACES_PROTOCOL` to choose
it for traces alone. gRPC is not supported.

A worker that cannot deliver traces logs `OTLP trace export failed` once, and again only after an
export has succeeded in between.

## Security events

The API and worker append a row to `security_events` and write a `security.event` log line for:

- sign-up, sign-in, sign-out, and failed sign-in or sign-up
- session revocation, password and passkey changes, and account deletion
- accounts the operator deactivated or reactivated ([turning an account off](./self-host-accounts.md#turning-an-account-off))
- model, MCP, connector, voice, memory, and secret credentials created, changed, or removed
- deployment settings changes, approval decisions, and approval policy changes
- refused private or internal destinations (`egress.refused`) and auth rate-limit hits

Each event has the user, space, client address, user agent, time, and a few identifiers. Events
never include message content, secrets, or tokens. Rows older than `SECURITY_EVENT_RETENTION_DAYS`
(default 90) are deleted, and Postgres rejects updates to the rows that remain.
An account's own events are also written to its organization's [audit log](./self-host-audit-log.md).

Operators read recent events through server-side database/log tooling. For example, query Postgres:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml exec postgres \
  psql -U ploomi -d ploomi -c 'SELECT "createdAt", type, ip, "userId", "userAgent", metadata
  FROM security_events ORDER BY "createdAt" DESC LIMIT 50'
```

Docker rotates container logs and drops them when it recreates a container. To keep them, ship
container stdout to your log sink with a collector. Security events reach the sink through the
API's own log shipping, and Postgres keeps them too.

## What to alert on

The queries below are pseudo-SQL over the JSON log lines, so translate them to your log sink. Field
names are the literal keys in each line: `message`, `security.event.type`, `client.ip`,
`user_agent.original`, `user.id`, and the `security.event.metadata` object. Tune the thresholds to
your traffic.

Sign-up bursts from one address:

```sql
SELECT "client.ip", count(*) FROM logs
WHERE message = 'security.event' AND "security.event.type" = 'auth.sign_up'
GROUP BY "client.ip", bucket(1 hour) HAVING count(*) > 3
```

Password guessing, from one address and across many:

```sql
SELECT "client.ip", count(*) FROM logs
WHERE "security.event.type" IN ('auth.sign_in.failed', 'rate_limit.hit')
GROUP BY "client.ip", bucket(15 minutes) HAVING count(*) > 10;

SELECT count(DISTINCT "client.ip") FROM logs
WHERE "security.event.type" = 'auth.sign_in.failed'
GROUP BY bucket(15 minutes) HAVING count(*) > 50
```

Probes of internal addresses. Any hit deserves a look:

```sql
SELECT "user.id", "security.event.metadata.host", "security.event.metadata.reason", count(*)
FROM logs WHERE "security.event.type" = 'egress.refused'
GROUP BY 1, 2, 3
```

Scripted clients on account routes:

```sql
SELECT "client.ip", "user_agent.original", count(*) FROM logs
WHERE "security.event.type" LIKE 'auth.%'
  AND ("user_agent.original" IS NULL
    OR lower("user_agent.original") SIMILAR TO '%(curl|wget|python|go-http-client|headless|okhttp|java/)%')
GROUP BY 1, 2
```

Credential and settings changes from an address that user has not signed in from:

```sql
SELECT * FROM logs c
WHERE (c."security.event.type" LIKE 'credential.%'
    OR c."security.event.type" = 'deployment.settings.changed')
  AND NOT EXISTS (SELECT 1 FROM logs s WHERE s."security.event.type" = 'auth.sign_in'
    AND s."user.id" = c."user.id" AND s."client.ip" = c."client.ip")
```
