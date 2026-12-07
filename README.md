<div align="center">

<img src="./docs/readme-hero.png" alt="The Ploomi logo above Ploo, the Ploomi mascot, and four teammates" width="720">

# Ploomi

### The open source Grok Bot and Meta Muse alternative you run yourself

**AI teammates that remember you, learn skills, drive their own computer and keep working while
you sleep. Powered by the ChatGPT, Claude or SuperGrok plan you already pay for.**

[![GitHub stars](https://img.shields.io/github/stars/prosyo-ai/ploomi-open-source-grokbot-alternative?style=social)](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative/stargazers)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](./LICENSE)
[![Self-hosted with Docker Compose](https://img.shields.io/badge/self--hosted-Docker%20Compose-2496ED?logo=docker&logoColor=white)](#quick-start)
[![Sponsored by Prosyo](https://img.shields.io/badge/sponsored%20by-Prosyo-black)](https://github.com/prosyo-ai)

[Quick start](#quick-start) · [Free apps](#free-apps-for-every-screen) ·
[Use your subscription](#bring-the-ai-plan-you-already-pay-for) · [Features](#what-your-bots-can-do) · [Screenshots](#screenshots) · [Docs](./docs) · [FAQ](#faq)

<img src="./docs/screenshots/demo.gif" alt="Asking a Ploomi bot to plan a trip, a bot running a morning brief routine, importing an agent and signing in with Claude" width="900">

**If Ploomi saves you a subscription,
[give it a star](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative/stargazers)
so the next person finds it too.**

</div>

## The story

You already pay for ChatGPT. Maybe Claude as well, or SuperGrok. Then an agent app comes along
and asks for one more subscription, just so a bot can remember you and get things done on the web.

Grok Bot and Meta Muse showed how good a personal AI agent can feel. They also showed the catch:
your memories, files and chats live on someone else's servers, someone else picks the models and
the limits, and you pay twice for intelligence you already have.

**Ploomi is the version you own.**

- One command starts the whole workspace on your laptop, a home server or a VPS.
- Sign in with the AI plan you already pay for, add any API key, or run a local model.
- Every bot gets its own memory, skills, routines and a real computer.
- Everything lives in your own Postgres, encrypted at rest.
- Apache 2.0. Fork it, change it, run it for yourself, your team or your customers.

No credits to buy. No waitlist. No paywall. Your bots, on your machine.

## Free apps for every screen

<div align="center">

<img src="./docs/readme-apps.png" alt="Free Ploomi apps for Android, Windows, Linux and the web, all connected to your own server" width="880">

[![Download for Android](https://img.shields.io/badge/Android-Download%20APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://app.ploomi.io/downloads/ploomi-android.apk)
[![Download for Windows](https://img.shields.io/badge/Windows-Download-0078D4?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI%2BPHJlY3QgeD0iNCIgeT0iNSIgd2lkdGg9IjE2IiBoZWlnaHQ9IjExIiByeD0iMS41IiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjIiLz48cGF0aCBkPSJNMiAxOWgyMCIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L3N2Zz4%3D)](https://app.ploomi.io/downloads/ploomi-windows-x64.exe)
[![Download for Linux](https://img.shields.io/badge/Linux-AppImage-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://app.ploomi.io/downloads/ploomi-linux-x86_64.AppImage)
[![Open on the web](https://img.shields.io/badge/Web-Your%20server-6D4AFF?style=for-the-badge&logo=googlechrome&logoColor=white)](#quick-start)

</div>

The apps are free and work with the server you start in the [quick start](#quick-start). Install
one, point it at your server and sign in with your account there.

| App     | Download                                                                         | Point it at your server                               |
| ------- | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Android | [APK](https://app.ploomi.io/downloads/ploomi-android.apk)                        | Tap **Use a custom server** on the sign-in screen     |
| Windows | [Installer, x64](https://app.ploomi.io/downloads/ploomi-windows-x64.exe)         | Choose **Existing instance** when the app first opens |
| Linux   | [AppImage, x86-64](https://app.ploomi.io/downloads/ploomi-linux-x86_64.AppImage) | Choose **Existing instance** when the app first opens |
| Web     | Built into your server                                                           | Open your server's address in any browser             |

On the same computer the address is [http://127.0.0.1:5173](http://127.0.0.1:5173). A phone needs
an address it can reach: see [connecting a phone](./docs/self-host-clients.md#connecting-a-phone-on-the-same-network).

## Bring the AI plan you already pay for

| You already pay for     | Connect it in Ploomi                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT Plus or Pro     | **Sign in with ChatGPT**                                                                                                                    |
| Claude Pro or Max       | **Sign in with Claude**                                                                                                                     |
| SuperGrok or X Premium  | **Sign in with SuperGrok or X Premium**                                                                                                     |
| GitHub Copilot          | **Sign in with GitHub Copilot**                                                                                                             |
| An API key              | OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, DeepSeek, Groq, MiniMax, Azure OpenAI, Amazon Bedrock, Vertex AI or Cloudflare Workers AI |
| Nothing at all          | A local model through Ollama, LM Studio, llama.cpp or vLLM                                                                                  |

A sign-in uses your plan's own allowance, and your provider's terms and limits still apply:
[model subscriptions](./docs/model-subscriptions.md) explains which plans allow it. Give a bot a
fallback model and it keeps going when one plan runs out. Running from source? Bots can also work
through the [Claude Code](./docs/self-host-models.md#claude-code-cli) or
[OpenCode](./docs/self-host-models.md#opencode-cli) CLI you are already signed in to.

## What your bots can do

- **Remember.** Each bot keeps its own memory, skills and routines, and picks up where it left off.
- **Use a real computer.** A browser, terminal, files and a full desktop in a Docker container on
  your machine. Watch it work, take over to sign in somewhere, then hand it back.
- **Work while you are away.** Routines start on a schedule, when a page changes, from a webhook,
  a Git event, an email or a Slack message.
- **Connect to your apps.** MCP servers and OpenAPI tools, or a connector key for thousands of apps
  such as Gmail, Slack, GitHub, Notion and Linear.
- **Learn skills.** Teach a bot a reusable way of working, or install skills from a directory.
- **Work as a team.** Put several bots in a group chat and @mention them. They split the work,
  check each other and report back.
- **Ask before acting.** Approval rules and an optional auto reviewer decide what a bot may do on
  its own and what it asks you first.
- **Talk.** Voice chat, spoken replies, calls and meetings.
- **Write things down.** Bots create pages and boards you can review and comment on.
- **Meet you where you chat.** Reach your bots from Slack, Microsoft Teams, Telegram, WhatsApp,
  iMessage and SMS.
- **Go everywhere.** The web app plus [free apps](#free-apps-for-every-screen) for Android, Windows
  and Linux, all talking to your own server.
- **Stay locked down.** Passwords, magic links, passkeys, two-factor sign-in, and Google, Apple or
  GitHub sign-in. Content is encrypted at rest and every query runs under row-level security.

## Ideas for your first hour

Paste one of these into a new bot:

- "Every weekday at 8, read Hacker News and my favourite blogs and send me a one-page brief."
- "Watch this product page and tell me when the price drops below $200."
- "Go through my inbox. Label, archive and draft replies, but ask me before you send anything."
- "Clone this repository, run the tests, fix the one that fails and open a pull request."
- "You research, you write, you edit. Together, write a launch post for my side project."

## Switch in a minute

Moving from Grok Bot, Meta Muse, OpenAI dots, ChatGPT, Claude, OpenClaw or Hermes? **Import an
agent** turns it into a Ploomi bot, with its instructions, memory and skills.
[How importing works](./docs/import-an-agent.md).

|                           | Hosted agent apps     | Ploomi                                                       |
| ------------------------- | --------------------- | ------------------------------------------------------------ |
| Where it runs             | Their cloud           | Your laptop, server or VPS                                   |
| Your chats and memories   | Their database        | Your own Postgres, encrypted at rest                         |
| Models                    | Their choice          | Your ChatGPT, Claude, SuperGrok or Copilot plan, any API key, or local |
| Price                     | Another monthly plan  | Free. You pay your model provider, if anyone                 |
| Source code               | Closed                | Open, Apache 2.0                                             |
| Leaving                   | Hard                  | Export your data any time                                    |

## Screenshots

<table>
  <tr>
    <td><img src="./docs/screenshots/chat.png" alt="A bot planning a trip and asking before it books anything"></td>
    <td><img src="./docs/screenshots/routine.png" alt="A bot setting up a weekday morning brief routine"></td>
  </tr>
  <tr>
    <td><img src="./docs/screenshots/models.png" alt="Model settings with Sign in with Claude or an API key"></td>
    <td><img src="./docs/screenshots/import.png" alt="Importing an agent from ChatGPT, Claude, Grok Bot, Meta Muse and other assistants"></td>
  </tr>
</table>

Screenshots are of Ploomi running locally with a fresh account. The replies come from a local demo
model so the examples read cleanly.

## Requirements

- **Docker** Engine 26 or newer with the Compose plugin (Docker Desktop on macOS and Windows).
- **2 CPU cores and 4 GB of RAM.** Ploomi uses about 1 GB. Each running bot computer can use up
  to 2 GB more.
- **About 10 GB of free disk** for the images Compose builds.
- **A model.** A subscription sign-in, an API key, or a local model server such as Ollama.

## Quick start

```bash
git clone https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative.git ploomi
cd ploomi
cp .env.example .env
```

Fill in the required secrets. On Linux, macOS, WSL or Git Bash this generates them for you:

```bash
for key in POSTGRES_PASSWORD POSTGRES_APP_PASSWORD; do
  sed -i.bak "s|^$key=.*|$key=$(openssl rand -hex 16)|" .env
done
for key in BETTER_AUTH_SECRET ENCRYPTION_KEY SANDBOX_SUPERVISOR_TOKEN SCREEN_PROXY_SECRET; do
  sed -i.bak "s|^$key=.*|$key=$(openssl rand -hex 32)|" .env
done
rm -f .env.bak
```

Start everything:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml up --build -d
```

The first build takes a while. Then open [http://127.0.0.1:5173](http://127.0.0.1:5173), create
your account, and connect a model in **Settings → Models**. Create a bot and say hello.

Keep `.env` safe and back it up with your data: `ENCRYPTION_KEY` is needed to read stored
credentials and encrypted content.

Once your own account exists, set `SIGNUPS_ENABLED=false` in `.env` and run the same
`docker compose ... up -d` command again so nobody else can sign up.

To update later, run `git pull` and the same command. Database migrations run on start.

## Configuration

Everything is configured in `.env`. [`.env.example`](./.env.example) lists every setting with a
short explanation. The ones most people change:

| Setting                                                   | What it does                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY`                                      | A model connection for every account, instead of adding one in the app            |
| `PLOOMI_ADMIN_EMAILS`                                     | Accounts that may choose the default model for everyone and add stdio MCP servers |
| `SIGNUPS_ENABLED`, `SIGNUP_ALLOWLIST`                     | Who can create an account                                                         |
| `BETTER_AUTH_URL`, `WEB_ORIGIN`, `API_URL`, `PLOOMI_HOST` | Your public address when you serve Ploomi on a domain                             |
| `GOOGLE_CLIENT_ID`, `GITHUB_CLIENT_ID`, `APPLE_CLIENT_ID` | Social sign-in, each with its secret                                              |
| `EMAIL_PROVIDER`, `SMTP_URL`, `EMAIL_FROM`                | Account email such as magic links and password resets                             |
| `COMPOSIO_API_KEY`                                        | The connector catalog for thousands of apps                                       |
| `SANDBOX_PROVIDER`                                        | Where bot computers run: `docker` by default, or a remote provider                |

More guides:

- [Getting started](./docs/getting-started.md) and [self-hosting](./docs/self-host.md)
- [Models](./docs/self-host-models.md) and [model subscriptions](./docs/model-subscriptions.md)
- [Sign-in and accounts](./docs/self-host-accounts.md)
- [Docker computers](./docs/self-host-docker-computers.md) and
  [other computer providers](./docs/self-host-sandbox-providers.md)
- [Import an agent](./docs/import-an-agent.md)
- [Serving Ploomi on a public address](./docs/self-host-production.md)
- [Backups](./docs/self-host-backups.md) and [troubleshooting](./docs/troubleshooting.md)

## Development

You need Node.js 24.15 or newer in the 24.x line, or Node.js 26+, pnpm 12 and Docker.

```bash
cp .env.example .env
pnpm install
pnpm sandbox:build
pnpm dev
```

`pnpm dev` uses the Postgres in `DATABASE_URL`, or starts one in Docker, applies migrations and
prints the web URL ([http://127.0.0.1:5173](http://127.0.0.1:5173) by default).
Point the free apps at that address to try them against your changes.

```text
apps/       web, api, worker and cli
packages/   domain, contracts, persistence, adapters, UI and test tooling
infra/      Compose stack and computer images
docs/       product and operations guides
```

Common checks: `pnpm lint`, `pnpm check`, `pnpm test` and `pnpm checks`.
[CONTRIBUTING.md](./CONTRIBUTING.md) covers the workflow.

## FAQ

**Is Ploomi really open source?** Yes. It is licensed under the Apache License 2.0. Use it at home
or at work, change it, and build on it, commercially too. Keep the license and NOTICE with copies
you share.

**Can I really use my ChatGPT or Claude subscription?** Yes, through the sign-in buttons in
**Settings → Models**. Your provider's terms and limits apply, so check
[model subscriptions](./docs/model-subscriptions.md) for your plan.

**Are the apps really free?** Yes. The Android, Windows and Linux apps are free to download and use
with your own server. They are ready-made builds; this repository holds the server and the web app
they connect to.

**Do I need a GPU?** No. A GPU only matters if you want to run local models.

**Does my data leave my machine?** Ploomi has no analytics or tracking. Outside traffic goes only
to the model providers, search and apps you configure, and to the sites your bots visit.

**Is Ploomi affiliated with Grok Bot or Meta Muse?** No. Those names belong to their owners and
appear here only to describe what Ploomi can replace and import from.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md), then
open an [issue](https://github.com/prosyo-ai/ploomi-open-source-grokbot-alternative/issues) or a
pull request. Report security problems privately as [SECURITY.md](./SECURITY.md) describes.

## Support Ploomi

- **Star the repository.** It is the simplest way to help other people find Ploomi.
- **Share it** with a friend who pays for an agent app.
- **Follow our sponsor.** Ploomi is sponsored by **[Prosyo](https://github.com/prosyo-ai)**. Follow
  Prosyo on GitHub for more open projects.

[![Star History Chart](https://api.star-history.com/svg?repos=prosyo-ai/ploomi-open-source-grokbot-alternative&type=Date)](https://star-history.com/#prosyo-ai/ploomi-open-source-grokbot-alternative&Date)

## License

Ploomi is licensed under the [Apache License 2.0](./LICENSE). See [NOTICE](./NOTICE) for
third-party attributions.

Ploomi, Ploo, Pip, the Ploomi logo and the Ploomi mascots are trademarks of Ploomi. The license
does not grant permission to use them, except to describe where the software comes from. Other
product names belong to their owners.
