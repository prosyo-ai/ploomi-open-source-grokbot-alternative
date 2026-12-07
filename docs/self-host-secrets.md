# Self-host secrets checklist

Required and optional credentials for the Compose stack in `infra/compose/docker-compose.yml`.

**Never commit `.env`, never paste secret values into issues/PRs, and never
overwrite an existing `.env` without an explicit backup.**

## Required keys

Copy `.env.example` to `.env` at the repository root and fill these:

| Key                        | Generate with          | Role                                                                          |
| -------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`        | `openssl rand -hex 16` | Postgres owner password inside Compose (migrations)                           |
| `POSTGRES_APP_PASSWORD`    | `openssl rand -hex 16` | Password of the app's `ploomi_app` login, which row-level security applies to |
| `BETTER_AUTH_SECRET`       | `openssl rand -hex 32` | Auth/session signing                                                          |
| `ENCRYPTION_KEY`           | `openssl rand -hex 32` | Encrypts stored credentials at rest                                           |
| `SCREEN_PROXY_SECRET`      | `openssl rand -hex 32` | Signs short-lived `/novnc/*` screen capabilities                              |
| `SANDBOX_SUPERVISOR_TOKEN` | `openssl rand -hex 32` | API ↔ sandbox supervisor auth                                                 |

Empty required keys fail closed when Compose validates the file (`${VAR:?Set … in .env}`).

Put the Postgres passwords in host-side `DATABASE_MIGRATION_URL` and `DATABASE_URL` too when
using the optional `infra/compose/docker-compose.postgres-host.yml` overlay. Keep the passwords
URI-safe: Compose interpolates them into `DATABASE_URL`. Hex from `openssl rand` is safe;
characters such as `@ : / ? # %` are not.

An existing Postgres volume keeps the user, password, and database from its first start. Keep
those values in `.env`, or change them in place with `ALTER ROLE` / rename. Recreate the volume
only after a backup (or when the data is disposable); `docker compose down -v` deletes all
Postgres state.

`ENCRYPTION_KEY` is 32 bytes of hex (64 hex characters), which `openssl rand -hex 32` produces.

## Distinctness rules

These must be **independent** random values (do not copy-paste the same
secret into multiple keys):

- `BETTER_AUTH_SECRET`
- `ENCRYPTION_KEY`
- `SCREEN_PROXY_SECRET`
- `SANDBOX_SUPERVISOR_TOKEN`

Rotating `ENCRYPTION_KEY` after credentials were stored makes old ciphertext
unreadable. Keep the original key for an existing deployment unless you
intentionally wipe encrypted material.

`ENCRYPTION_KEY` also derives the default master key for chat, memory and file
encryption, so changing it also makes that content unreadable. To move content
off it, set `ENCRYPTION_MASTER_KEYS` and run the rotation in
[content-encryption.md](content-encryption.md), which re-wraps the space keys
without stranding content. Keep `ENCRYPTION_KEY` unchanged afterwards: stored
credentials still depend on it.

With `MASTER_KEY_PROVIDER=aws-kms`, these and the other API and worker
secrets can be kept in `.env` wrapped by the key manager instead of in
plaintext ([wrapped settings](content-encryption.md#wrapped-settings)).

## Optional keys (leave blank if unused)

| Key(s)                                                                     | When needed                                                                                         |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY`                                                       | Deployment-wide OpenRouter models                                                                   |
| `TYPESAFE_API_KEY`                                                         | Optional TypeSafe Jev Auto Review verifier (`PLOOMI_AUTO_REVIEW_PROVIDER=jev`)                      |
| `COMPOSIO_API_KEY`                                                         | Composio managed catalog                                                                            |
| `PIPEDREAM_CLIENT_ID` / `PIPEDREAM_CLIENT_SECRET` / `PIPEDREAM_PROJECT_ID` | Pipedream Connect managed catalog                                                                   |
| `DIGITALOCEAN_ACTION_GATEWAY_TOKEN`                                        | DigitalOcean Action Gateway managed catalog                                                         |
| `E2B_API_KEY` / `DAYTONA_API_KEY` / `BOAT_API_KEY` / `DIGITALOCEAN_TOKEN`  | Remote computers when `SANDBOX_PROVIDER` is not `docker`                                            |
| `EMAIL_PROVIDER` / `EMAIL_API_KEY` / `SMTP_URL` / `EMAIL_FROM`             | Optional account email via Resend API or SMTP                                                       |
| `BOT_EMAIL_SMTP_URL`                                                       | Separate TLS SMTP connection for bot sending; see [bot email](./self-host-inbound-email.md#sending) |
| `EXPO_ACCESS_TOKEN`                                                        | Mobile push when the Expo project enables enhanced push security                                    |
| Messaging tokens (Slack, Telegram, …)                                      | Only if you enable those surfaces                                                                   |

Optional `APNS_VOIP_KEY_ID`, `APNS_VOIP_TEAM_ID`, and `APNS_VOIP_PRIVATE_KEY` enable
[iOS VoIP ringing](./self-host-clients.md#mobile-incoming-calls). Keep the `.p8` contents in the secret manager.

Blank optional keys are normal for a minimal first start.

## Checking the stack

From the repository root:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml up -d --build
# inspect key NAMES only if debugging; never log values
curl -fsS http://127.0.0.1:3100/internal/health
```

If `sandbox` in `/internal/health` is `"none"` or the supervisor never becomes healthy,
check that `SANDBOX_SUPERVISOR_TOKEN` is set and non-empty for the Docker
computer path. A missing token is a setup failure, not an "optional tighten
later" item.

## Recovery without reprinting secrets

- Lost UI password: use SMTP recovery if configured; otherwise operator
  identity recovery is out of band (DB). Prefer not to rotate
  `BETTER_AUTH_SECRET` casually on a live deploy.
- Lost `.env`: from backup only. Recreating random secrets on a volume that
  still holds Postgres data will desynchronize passwords and encryption.
- Moving hosts: copy `.env`, the `data` directory and the Postgres volume together; treat `.env`
  as secret material in transit.

## Related

- [Self-hosting](./self-host.md)
- [Configuration](./self-host-configuration.md)
- [Storage and encryption](./self-host-storage.md)

## Optional credential storage

Stored credentials can use self-hosted Infisical while short-lived secrets stay
encrypted in Postgres. See [Infisical setup, migration, and rollback](./infisical-secrets.md).
