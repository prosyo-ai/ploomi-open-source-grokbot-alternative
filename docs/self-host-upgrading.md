# Upgrading

Upgrade a Compose install by updating the checkout and rebuilding its images.

## Upgrade

1. Take a backup first ([backup and restore](./self-host-backups.md)).
2. From the repository root, pull the new source and rebuild and restart the stack:

   ```bash
   git pull
   docker compose --env-file .env -f infra/compose/docker-compose.yml up -d --build
   ```

   Add any override files you use, such as `-f docker-compose.override.yml`, after the base file.
3. Check that the services are running with
   `docker compose --env-file .env -f infra/compose/docker-compose.yml ps`.

Database migrations run on start: the one-shot `migrate` container applies them before the API
starts, so a failed migration keeps the new API from starting. Its logs
(`docker compose ... logs migrate`) say why. Compose stops the old worker before it starts the new
one, and the stop waits for the jobs it is running to finish, for up to 50 minutes, instead of
cutting them off.

To have `/internal/health` report the revision you run, build with
`docker compose --env-file .env -f infra/compose/docker-compose.yml build --build-arg GIT_SHA="$(git rev-parse HEAD)"`
before `up -d`.

## Going back

Migrations change the database, so an older checkout may not run against it. To go back, check
out the previous commit, rebuild, and [restore](./self-host-backups.md#restore) the backup you took
before upgrading.

## Source checkouts

A `pnpm dev` checkout upgrades with `git pull` and `pnpm install`; `pnpm dev` applies migrations
when it starts.
