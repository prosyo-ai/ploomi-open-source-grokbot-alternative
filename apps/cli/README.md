# Ploomi CLI

Chat with your [Ploomi](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative) bots and delegate tasks from a terminal or script.

## Install

Requires Node.js 24 or later.

```sh
npm install --global @ploomi/cli
```

## Connect to Ploomi

In Ploomi, open **Settings → API keys** and create a key. Run `ploomi login`
and enter your Ploomi server URL and API key when prompted.

```sh
ploomi login
ploomi bots
```

## Chat and delegate tasks

Use a bot's exact name or the ID shown by `ploomi bots`. The examples use a bot
named `Research`.

```sh
ploomi chat Research "Summarize this week's release notes"
ploomi task create Research "Compare these three vendors and report back"
ploomi task get TASK_ID
ploomi task wait TASK_ID
ploomi task send TASK_ID "Include pricing in the comparison"
```

Replace `TASK_ID` with the ID printed by `ploomi task create`. Add `--wait` to
`task create` or `task send` to wait in the same command. Add `--json` to bot,
chat, or task commands for machine-readable output. For scripts, set
`PLOOMI_URL` and `PLOOMI_API_KEY` to override the saved login.

Run `ploomi --help` for command options. See the
[Ploomi API documentation](../../docs/bot-api.md)
for more on authentication, tasks, and callbacks.
