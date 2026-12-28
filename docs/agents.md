# Agents

An agent is a command-line program, such as Codex or Hermes, that runs on the user's machine. The user signs in with their own account. Innkeep never sees that sign-in.

## Files

Each folder in `agents/` holds one agent.

| File | Purpose |
| --- | --- |
| `agent.json` | Title, maker, terms, sign-in note, version and runtime |
| `commands.json` | Fixed commands for setup, start and health |
| `Dockerfile` | Pinned build. It checks the download against the maker's published hash |
| `compose.yaml` | One container with two volumes, `agent_home` and `workspace` |
| `icon.svg` or `icon.png` | The maker's logo |

`bun run apps/api/catalog.mts` checks these files and writes `packages/shared/agents.ts` and `packages/drivers/src/builds.ts`. Run `make agents APP=codex` to build one and check that its files survive a restart and a rebuild.

Logos come from the makers' GitHub pages and from `@lobehub/icons-static-svg` 1.107.0 (MIT).

## Isolation

- Each agent runs as user 1000 with every Linux capability dropped, under gVisor. Hermes uses `runc`, because its SQLite database is untested on gVisor.
- Containers have no Docker socket, no Boxd key and no published port.
- A firewall loads before Docker starts. It blocks an agent from the machine, the metadata address, apps and other agents. The internet stays open.
- A closed-source agent is built on the user's own machine. Innkeep never redistributes its files.

## Terminal

The browser opens `/api/terminal/<machine>/<agent>/<start|shell|onboard>/<1-6>`.

1. The dashboard makes a random ticket and posts it. The API stores a hash for 30 seconds, tied to the user, machine, agent, action and session.
2. The WebSocket spends the ticket once. The gateway accepts only the dashboard's own origin.
3. The API connects to `ttyd` on the machine through a Boxd route that requires sign-in. The Boxd key stays in the Worker.
4. `ttyd` can run one program, `ik-agent`. It accepts only names, actions and sessions written into it, then opens `tmux` inside the container.

Frames pass straight through. Nothing typed or shown is logged or stored. A session keeps running after the page closes.

A program in the terminal may write to the clipboard. It may not read it.

## SSH

Adding the first public key starts a second SSH server on port 2222 and gives it a public port. It accepts keys only, refuses forwarding and SFTP, and always runs `ik-agent`. Removing the last key closes the port. Show the host key fingerprint so the user can compare it. The Connect tab explains how to find or create a key, connect, check the fingerprint and leave. Its commands work in Terminal and in PowerShell.

## Claude Code

Claude Code is available in Innkeep. The owner of Innkeep accepted Anthropic's Commercial Terms on 2026-12-28. Users sign in with their own account.
