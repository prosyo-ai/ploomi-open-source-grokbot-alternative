# Backup and restore

Back up the database and application data, and keep copies off the machine.

## Back up

Run this from the repository root while the Compose stack is up:

```bash
./scripts/backup.sh
```

This dumps Postgres (`pg_dump`) and archives `data/` into `backups/<stamp>/`. Backup
directories have mode `0700`, and both artifacts have mode `0600`, including on reused paths.
A missing `data/` fails the backup; `PLOOMI_BACKUP_SKIP_HOMES=1` backs up only the database and
writes an empty archive that restore treats as omitted homes. A failed dump or archive leaves a
previous backup under the same stamp intact. Use a fresh stamp if the destination contains other
files. The script reserves `backups/.pending/` for work in progress. If a run is killed during
publication, check that no backup is running and recover `.pending/<stamp>/previous` if the
original stamp is missing before clearing that stamp's staging directory.

## Keep copies off the machine

A backup on the same disk does not survive losing it. The dump and archive are plaintext, so
encrypt them before copying them elsewhere, for example with [age](https://age-encryption.org) to
a public key whose private key you keep on another machine. Keep a copy of `.env` with them, kept
just as private: without `ENCRYPTION_KEY` (and `ENCRYPTION_MASTER_KEYS`, if set), stored
credentials and encrypted content cannot be read.

## Restore

For backups created by `scripts/backup.sh`, use an empty database in the Compose stack. Both scripts use the Postgres container’s `POSTGRES_USER` and `POSTGRES_DB` settings
(defaulting to `ploomi` in Compose). The script validates and extracts the homes archive in a clean sibling directory
before touching the database, then stops the API, worker, and supervisor. It rejects a `data/`
path that is a symlink or a non-directory. Stop bot computers and any other processes that
write to this database or tree before running the script.
The script waits up to 60 seconds for Postgres to accept connections. If it fails, the script prints
the command to read the Postgres logs and leaves the writers stopped.

The SQL import runs in one transaction and stops on the first error, including conflicts with
existing tables. An invalid archive or failed import leaves the current data tree unchanged.
After SQL succeeds, the script moves the current tree to `data.rollback.<random>/data`,
prints that path, and replaces `data/` with the saved tree. Files absent from the snapshot
do not remain in the active tree. A missing homes archive or an empty archive from omitted homes
leaves `data/` unchanged. An archive containing an empty `data/` directory replaces it with an
empty tree.

Application services start only after the import and tree replacement succeed. Once writer
shutdown starts, a later failure or interruption makes the script attempt to stop the API,
worker, and supervisor again. This includes services that started before final startup failed.
The script preserves the original failure status even if cleanup fails. If Docker cannot stop
the services, stop them before recovery.

A failure after the SQL commit cannot roll back the database automatically. Leave the
application stopped, preserve both trees, and recover a matching database before moving the
rollback tree back to `data/`. Keep a separate database backup from before recovery if you
need that rollback.

```bash
./scripts/restore.sh backups/<stamp>
```

## Moving an account between installs

To move an account from one install to another, use **Settings → Export data** on the old
install and **Import data** on the new one. The export is a zip of every space you belong
to: bots, chats, files, memory, routines, skills, bot workspace files and, in spaces you own,
the board. Content is decrypted inside the zip, so keep it private. Importing creates new
spaces you own. Routines arrive switched off. Credentials and connections (model keys, apps,
MCP servers, messaging) stay behind, so connect them again on the new install. Workspace files
over 8 MiB are left out, the export must stay under 4 GiB, and the upload must finish within
the server's request timeout (5 minutes by default in Node).
