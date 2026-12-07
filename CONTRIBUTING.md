# Contributing to Ploomi

Thanks for helping. Bug reports, ideas and pull requests are welcome on
[GitHub](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative).

[AGENTS.md](AGENTS.md) holds the engineering rules for people and coding agents. Read it before
your first change.

## Run locally

Follow [Development](README.md#development) for prerequisites and startup commands.

For a new Git worktree, run `pnpm setup:worktree`. It copies the main checkout's local `.env` if
one exists and keeps any `.env` already in the worktree. Then run `pnpm install --frozen-lockfile`.

## Checks

| Command                     | When to run                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                 | Default. Units, properties, and in-process contracts. Scripted runtime, fake sandbox, in-memory wakeup. No live connector or model-provider calls. |
| `pnpm test:integration`     | Postgres via Testcontainers: product journeys, authorization, executor lifecycle, Graphile / LISTEN/NOTIFY. Needs Docker.                          |
| `pnpm test:e2e`             | Playwright against the emulated API. Needs Docker.                                                                                                 |
| `pnpm test:canary`          | Live provider canaries. Needs keys.                                                                                                                |
| `pnpm test:pi`              | Real Pi against a local HTTP model fixture: streaming, tool round trips, failures and cancellation. No keys.                                       |
| `pnpm test:computer-replay` | Real Pi and Docker Chromium against a local model fixture. Needs the computer image; no keys or Electron windows.                                  |
| `pnpm test:evals --list`    | List agent-quality cases. Add `--live` and a model connection to measure repeated real-model task success.                                         |
| `pnpm test:computer`        | Real vision model and E2B desktop. Needs keys; see [computer verification](docs/computer-runtime.md#verification).                                 |
| `pnpm check`                | TypeScript checks via `tsrs`.                                                                                                                      |
| `pnpm lint`                 | Biome lint and format check.                                                                                                                       |
| `pnpm checks`               | Repository conventions under `scripts/checks/`. Run before opening a pull request.                                                                 |

## UI strings and translations

Add or change web strings in code only, with Lingui's `t` or `<Trans>`. Untranslated
strings show in English. Keep catalog updates (`pnpm intl:extract`) in their own pull request.

## Secrets

- Never commit `.env` files or secrets.
- Never paste API keys, tokens, or passwords in issues or pull requests.
- Use placeholders in examples (`your-openrouter-key`).

## Pull requests

- Keep each pull request to one feature or fix, and target `main`.
- Use a plain-sentence title, then describe What, Why, Changes and Tested, as
  [AGENTS.md](AGENTS.md) says.
- Ploomi is licensed under the [Apache License 2.0](LICENSE). By opening a pull request you
  agree that your contribution is licensed under it too.

## Contact

- Vulnerabilities: see [SECURITY.md](SECURITY.md).
- Questions and bugs: open an
  [issue](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative/issues).
