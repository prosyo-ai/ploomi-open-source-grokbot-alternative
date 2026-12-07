# Self-hosting Ploomi

Run the API, worker, web app, database and bot computers on a machine you control.

The signed-in product is a long-running API, a Graphile Worker, Postgres, and a computer provider
(the Docker supervisor by default, or a remote provider such as E2B, Daytona, CreateOS or Boat). It
is not a static site.

## What you need

- A machine with 2 vCPUs and 4 GB of RAM. Ploomi itself uses about 1 GB; each running bot computer
  can use up to 2 GB (`PLOOMI_COMPUTER_MEMORY`), so add memory for several busy bots or use a
  remote computer provider.
- Docker Engine 26 or newer with the Compose plugin (Docker Desktop on macOS and Windows), Git and
  OpenSSL.
- A model: an OpenRouter key, a connection added in the app after signup, or a model server you
  run yourself ([models](./self-host-models.md)).

## Docker Compose (single machine)

1. Clone the repository and create `.env`:

   ```bash
   git clone https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative.git ploomi
   cd ploomi
   cp .env.example .env
   ```

2. In `.env`, set `POSTGRES_PASSWORD` and `POSTGRES_APP_PASSWORD` (`openssl rand -hex 16` each),
   plus `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY`, `SANDBOX_SUPERVISOR_TOKEN` and
   `SCREEN_PROXY_SECRET` to independent long random strings (`openssl rand -hex 32` each). The
   [secrets checklist](./self-host-secrets.md) explains each one.
3. Optional: set `OPENROUTER_API_KEY` for a deployment-wide model connection, or add a model
   connection in the app after signup. Claude Pro or Max and eligible ChatGPT plans connect with
   their own sign-in in **Settings → Models** ([model subscriptions](./model-subscriptions.md)).
   Set `COMPOSIO_API_KEY` only if you want Plugins.
4. Build and start the stack from the repository root:

   ```bash
   docker compose --env-file .env -f infra/compose/docker-compose.yml up --build -d
   ```

5. Open [http://127.0.0.1:5173](http://127.0.0.1:5173) and create your account. Signup never
   grants server-administration permissions.

Once your account exists, set `SIGNUPS_ENABLED=false` in `.env` and run the same `up -d` command
again so nobody else can sign up ([accounts](./self-host-accounts.md)). Keep existing
`ENCRYPTION_KEY` values so stored credentials stay decryptable, and back up `.env` with your data.

On Windows, if an older clone with `core.autocrlf=true` leaves the computer pane hung on boot (`bash\r` in sandbox logs): from a clean worktree, set `git config core.autocrlf false`, run `git add --renormalize . && git checkout -- .`, then rebuild with `pnpm sandbox:build`.

Compose builds every image from the checkout and runs Postgres, the sandbox supervisor (Docker
socket), a one-shot `migrate` container, the API, the worker and a Vite preview of the web app.
Bot computers are sibling containers (`ploomi/computer:local`, built by the `computer` service or
`pnpm sandbox:build`) on separate per-bot networks; only the supervisor and screen proxy join each
one. The API process does not get an unrestricted Docker socket; the supervisor owns the lifecycle.
Open **Agent computer** on a bot, or send a message that uses the desktop, to see the local Docker
computer.

Postgres stays on the Compose network only (not published on the host). Credentials come from
`.env` (`POSTGRES_PASSWORD` is required). Prefer a URI-safe value (`openssl rand -hex 16`);
characters such as `@ : / ? # %` break the interpolated `DATABASE_URL` inside Compose. Official
Postgres images set user, password, and database only on first volume init, so an existing
database volume keeps its original identity: keep those values in `.env`, or change them in place
with `ALTER ROLE` / rename. Recreate the volume only after a backup (or when the data is
disposable); `docker compose down -v` deletes all Postgres state. For host-side clients
(`pnpm db:migrate`, GUI tools), add `infra/compose/docker-compose.postgres-host.yml` so Postgres
is published on loopback `127.0.0.1:5433`, or use
`docker compose --env-file .env -f infra/compose/docker-compose.yml exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`.
Do not publish Postgres on a public interface.

## Reaching it from other devices

Compose binds the web app to loopback (`127.0.0.1:5173`) and proxies `/api` and `/rpc` to the API,
so do not expose `:3100`.

- On your local network or tailnet, follow [Apps and clients](./self-host-clients.md): it covers
  `PLOOMI_WEB_BIND`, the Tailscale profile and connecting the mobile app.
- To also reach the web app by other hostnames (a LAN IP or a tailnet name, for example), list
  them comma-separated in `PLOOMI_ALLOWED_HOSTS`. Vite preview rejects any other `Host` header,
  and the computer screen then stays blank.
- On a public domain, put a TLS reverse proxy in front of `127.0.0.1:5173`, set
  `BETTER_AUTH_URL`, `WEB_ORIGIN` and `API_URL` to that HTTPS origin and `PLOOMI_HOST` to its
  hostname. See [Public host](./self-host-production.md).

If downloads or image pulls are blocked, use the
[restricted-network guide](./self-host-restricted-network.md) for mirror settings.

## Local (source checkout)

Same as the README development steps: `.env` from `.env.example`, `pnpm sandbox:build`, `pnpm dev`, then the URL it prints ([http://127.0.0.1:5173](http://127.0.0.1:5173) by default, or `http://localhost:5173`; both loopback hosts are trusted). The [desktop app](./desktop-app.md) connects to that address too.

On headless Linux hosts running the API and worker directly, install Fontconfig and a Latin font for PNG chart labels. On Debian and Ubuntu, install `fontconfig` and `fonts-dejavu-core`.

For source development in WSL, keep the checkout and `data` directory in the Linux filesystem (for example, `~/ploomi`), and run `pnpm dev` as your normal user. The host-run supervisor matches bot container UID/GID to that user. If Docker Desktop container IPs are unreachable, set `SANDBOX_CONTROL_VIA_LOOPBACK=true` in `.env`; this publishes the token-protected control service on a random loopback port. Leave this unset for the Compose-hosted supervisor.

Compose bot homes mount only their own subdirectory of the application volume using Docker volume semantics. Docker's internal volume paths are never used as host bind mounts.

## Configure and operate

- [Configuration](./self-host-configuration.md): how settings reach each service, run limits, the
  database and outbound proxies.
- [Secrets](./self-host-secrets.md): the required keys and how to keep them.
- [Sign-in and accounts](./self-host-accounts.md): who can sign up, [setting up a team](./self-host-accounts.md#set-up-a-team),
  email, social sign-in, passkeys and passwords.
- [Models](./self-host-models.md): model providers, local models, approvals, media generation and
  voice.
- [Tools and integrations](./self-host-integrations.md): web search, memory, MCP servers,
  messaging apps, cloud coding agents and payments.
- [Bot email addresses](./self-host-inbound-email.md): an address for each bot, so mail you
  forward or CC to it starts its routines.
- [Webhooks on a private network](./self-host-webhooks.md): receive webhooks while the app stays
  on your tailnet, LAN or VPN.
- [Computer providers](./self-host-sandbox-providers.md) and
  [Docker computers](./self-host-docker-computers.md): where bot computers run and how they are
  limited.
- [Storage and encryption](./self-host-storage.md): content encryption, object storage and upload
  limits.
- [Public host](./self-host-production.md): serving Ploomi on a domain behind your own reverse
  proxy.
- [Backup and restore](./self-host-backups.md) and [upgrading](./self-host-upgrading.md).
- [Logs and monitoring](./self-host-observability.md): logs, error reports, traces and security
  events.
- [Audit log](./self-host-audit-log.md): who did what in each organization, and how long it is kept.
- [Apps and clients](./self-host-clients.md): mobile and desktop apps, push, client updates and web
  page settings.
- [Status page](./status-page.md): the public health page at `/status.html`.
- [Restricted networks](./self-host-restricted-network.md): mirrors when downloads are blocked.

## Admin commands

`admin.js` runs operator tasks from the API container. It needs shell access to the server and opens
no port. Run it from the repository root:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml exec api   node dist/cli/admin.js bot webhook-key <bot-id> [--rotate] [--json]
```

`bot webhook-key` gives a bot that has no webhook key a new one and prints its webhook URL
(the [published webhook address](./self-host-webhooks.md) when there is one, else `API_URL`, +
`/api/v1/bots/<bot-id>/webhook`) and the key. When the bot already has one, it
prints only the URL; `--rotate` replaces the key, and the old one stops working. `--json` prints
one line, `{"botId","url","key","created"}`, for piping into another program so the key stays
out of chat and logs. Each new key is recorded as a `credential.changed`
[security event](./self-host-observability.md#security-events) with `by: operator`.

`webhooks check` and `webhooks unpublish` manage the published webhook address; see
[webhooks on a private network](./self-host-webhooks.md).

### Account deletion

```sh
node dist/cli/admin.js account delete person@example.test --confirm
```

Omit `--confirm` to preview the target. Account deletion uses the same cleanup as Settings: it
permanently removes the account and the Spaces that go with it, and requires the database job
runner.

## Reporting a problem

Create a diagnostics report from the repository root:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml exec api node dist/cli/diagnostics.js
```

The report lists the revision, which features are on, migration status, each bot's MCP servers with
their health, and the latest runs. It prints no secrets, settings values, names, addresses,
paths or message content; servers, bots and runs appear only as short hashes. Attach it to an
[issue](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative/issues) when you
report a problem.

When a user asks their bot to report a bug or send feedback, the report is saved on your server
in the `feedback_reports` table, with the chat, bot and run it came from. Nothing is sent
anywhere else.
