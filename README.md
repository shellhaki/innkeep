<p align="center">
  <a href="https://innkeep.tech"><img src="apps/web/public/innkeep-social.png" alt="Innkeep. Self-host apps and AI agents. Over 100 apps to pick from." width="100%"></a>
</p>

<h3 align="center">Self-host apps and AI agents without setting up a server.</h3>

<p align="center">
  <a href="https://innkeep.tech">Website</a> ·
  <a href="https://innkeep.tech/machines">Open Innkeep</a> ·
  <a href="https://docs.innkeep.tech">Docs</a> ·
  <a href="https://docs.innkeep.tech/security">Security</a> ·
  <a href="https://github.com/shellhaki/innkeep/discussions">Discussions</a>
</p>

<p align="center">
  <a href="https://github.com/shellhaki/innkeep/actions/workflows/check.yml"><img src="https://github.com/shellhaki/innkeep/actions/workflows/check.yml/badge.svg" alt="Check status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ffab76" alt="MIT license"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/contributions-welcome-ffab76" alt="Contributions welcome"></a>
</p>

Pick an app. Innkeep installs it on your machine, gives it an HTTPS address and keeps it private until its admin account is safe. Run it on a [Boxd](https://boxd.sh) machine or on a server you already have.

![A machine in Innkeep with two running apps, live CPU and memory](docs/images/machine.png)

## What you get

- **An app catalog.** Automation, notes, media, monitoring, finance, developer tools and more.
- **AI agents that keep working.** Install one, sign in through a terminal in your browser, then close the tab. Add an SSH key to connect from your own terminal.
- **An address for each app.** You get a free one with HTTPS at once, and you can add your own domain.
- **Live CPU and memory** for the machine and each app.
- **Tested upgrades** for n8n, Uptime Kuma and Memos on Boxd. A copy of the machine gets the new version first. You approve it, and a failed upgrade rolls back.
- **Your data on your machine.** App data and app passwords stay there.

## Over 100 apps

![Icons of the apps in the catalog](docs/images/apps.png)

![The app picker, with n8n selected](docs/images/picker.png)

Every image is pinned to an exact digest. Many apps are still marked **Untested**. You can install and use those, but only you can open them. [Testing one](CONTRIBUTING.md#add-or-test-an-app) is a great first contribution. See the [full list](docs/catalog.md).

## 16 AI agents

![Icons of the agents](docs/images/agents.png)

Codex, Claude Code, OpenClaw, Hermes, Gemini CLI, GitHub Copilot CLI, OpenCode, Goose, Aider, Cline, Crush, Kilo Code, Kimi Code, Muse Code, Pi and Qwen Code. Agents run in their own sandbox on a Boxd machine. [How agents work](docs/agents.md).

## Start

1. Open [innkeep.tech/machines](https://innkeep.tech/machines) and sign in with your email.
2. Add a machine. Link a Boxd account, or choose **Your own server** and paste one command on it.
3. Choose **Add service** and pick an app.

Innkeep is free. Boxd bills you directly for the machines you run there.

Your own server needs Ubuntu 22.04+ or Debian 12+ on x86-64. Its apps listen on loopback only and connect out through a tunnel, so you open no ports for them. Agents, Dokploy, Coolify and tested upgrades need Boxd. Read the [server guide](docs/own-machine.md) before you connect one, because Docker access gives Innkeep root access to that server.

## How it works

```mermaid
flowchart LR
  you([You]) --> gateway
  visitor([Visitor]) --> gateway
  subgraph Cloudflare
    gateway[Gateway Worker] --> api[Private API]
    api --> jobs[Workflows and Durable Objects]
  end
  api --> db[(Postgres)]
  jobs --> boxd[Boxd machine]
  jobs --> tunnel[Tunnel] --> server[Your own server]
  api -. app traffic .-> boxd
  api -. app traffic .-> tunnel
```

The browser talks only to the gateway. The API behind it has no public address. Machine jobs run as workflows, so a lost connection never leaves one half done without a record. Read more about the [infrastructure](https://docs.innkeep.tech/infrastructure) and [how we use Boxd](https://docs.innkeep.tech/boxd).

## Security

- Saved keys are encrypted twice: AES-256-GCM, then X25519 with ML-KEM-768.
- A new app opens to visitors only after Innkeep proves that its admin account exists.
- Every query for user data is limited to that user.

Innkeep is young and has had no independent security audit. The hosted service can decrypt the keys it uses for you, and there are no automatic backups yet. Read the [full limits](https://docs.innkeep.tech/security#limits), and [report a problem privately](SECURITY.md).

## Develop

You need [Bun](https://bun.sh) 1.5, Node.js 24+ and local Postgres.

```sh
git clone https://github.com/shellhaki/innkeep.git
cd innkeep
make setup
bun run dev:web
```

Open `http://localhost:3000/machines`. It runs on sample data and needs no keys. `make check` runs every test and never creates a real machine.

| Folder | Holds |
| --- | --- |
| `apps/web` | Landing page, docs and dashboard |
| `apps/api` | Gateway, private API and workflows |
| `apps/collector`, `apps/connector` | Programs that run on the machine |
| `packages/drivers` | Boxd and own-server code |
| `packages/db` | Database access and migrations |
| `templates`, `agents` | One folder for each app and agent |

[API](docs/api.md) · [Add an app](docs/templates.md) · [Run your own copy](docs/deploy.md) · [Design](DESIGN.md) · [Plan](docs/plan.md)

## Contribute

Test an app, fix a template, improve the docs or report a bug. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). App and agent names and logos belong to their owners. See [NOTICE.md](NOTICE.md).
