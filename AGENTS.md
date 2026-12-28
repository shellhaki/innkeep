# AGENTS.md

Instructions for coding agents working on Innkeep. Read this before every task.

## What we're building

Innkeep is an open-source control plane for self-hosted machines and services. A user connects their Boxd account, creates a service in one click, watches live metrics, and upgrades safely by testing on a fork first.

- A user creates isolated Boxd machines and installs one or more services on each. Every service has its own Compose project, port and storage.
- Innkeep is a hosted app. The code is open, so people can also deploy their own copy.
- The full plan is in `docs/plan.md`. If it conflicts with this file, stop and ask.

**Version 1 scope:** connect Boxd, list machines, create a service, live metrics, safe upgrade. The workspace supports n8n, Uptime Kuma, Memos, Gitea and Umami. Only the original three support safe upgrades.

**Your own server:** Users may connect an x86-64 Ubuntu or Debian server by pasting one command. Follow [the server guide](docs/own-machine.md). Keep every app port on loopback. Never delete the server, adopt unrelated Docker resources or offer whole-machine apps, agents, resize, sleep or safe upgrades on it.

**Not in version 1:** adopting existing services, teams, Postgres as a service, a public SDK or a CLI. Don't build or scaffold these.

## Stack

Don't replace or add to these without asking.

| Part | Choice |
| --- | --- |
| Language | TypeScript, strict mode, everywhere |
| Dashboard | Next.js App Router, Tailwind, on Cloudflare Workers through OpenNext |
| API | Hono on its own Cloudflare Worker |
| Jobs | Cloudflare Workflows |
| Live data | Durable Objects with WebSocket hibernation |
| Database | Neon Postgres through Hyperdrive, using `pg` and plain SQL. No ORM |
| Boxd | `@boxd-sh/sdk/web`, the official SDK |
| Validation | Zod |
| Tests | Vitest |
| Packages | Bun workspaces. Commit `bun.lock`, and never use npm, pnpm or yarn |

## Repository

```
apps/web            Next.js dashboard
apps/api            Hono API, Workflows, Durable Objects
apps/collector      runs on each machine, sends metrics
packages/drivers    machine driver interface and Boxd driver
packages/db         SQL queries and migrations
packages/shared     types and validation used by every app
templates/          one folder per service
docs/plan.md        full build plan
```

- Only `packages/drivers` may import the Boxd SDK.
- Only `packages/db` may contain SQL.
- `apps/web` never talks to Neon or Boxd. It calls `apps/api` through a service binding.

## Commands

Keep these root scripts working. If one doesn't exist yet, add it in the phase that needs it.

```
bun run dev          run the dashboard and API locally
bun run typecheck    type-check every package
bun run lint         lint every package
bun run test         run tests with the fake driver
bun run db:migrate   apply migrations
bun run build        build everything and check the size budget
```

Always include `run`. Plain `bun test` and `bun build` start Bun's own tools instead of these scripts.

Bun is for installing packages and running scripts. `apps/web` and `apps/api` run on Cloudflare Workers, so never use `Bun.*` or `bun:*` APIs in them or in `packages/`.

Run `bun run typecheck`, `bun run lint` and `bun run test` before saying a task is done.

## Platform rules

### Cloudflare Workers

- Import the Boxd SDK from `@boxd-sh/sdk/web`, never the default entry, which uses raw gRPC.
- `streamExec()` doesn't work on Workers. Use one-shot `exec()`.
- Start slow commands, such as image pulls, in the background on the machine, then poll. Don't hold an SDK call open.
- Create one `pg` client per request from the Hyperdrive connection string. Never share a client between requests.
- Don't keep user data in global variables. Workers reuse them between requests.

### Workflows

- Every step must be safe to run twice.
- Workers Free allows 50 external requests per Workflow instance, retries included. Run anything that calls Boxd through the `Runner` Durable Object, where each attempt is its own invocation.
- Return a reason from `failures` in `packages/drivers`. Never store or show an upstream message.
- Before creating a machine, look for one that already has this service's label.
- Never return secrets from a step. Step results are stored.
- Record each step's progress in `job_steps` for the dashboard.
- Clean up on failure. A failed job must not leave a machine nobody can see.

### Durable Objects

- One per machine.
- Use the WebSocket hibernation API. Avoid `setInterval` and `setTimeout`, which stop hibernation.
- Memory is lost on hibernation. Keep connection details in attachments and samples in storage.
- Metrics stay here. Never write them to Neon.

### Boxd machines

- Always create service machines as isolated. This can't be changed later.
- `keep_awake: true` turns auto-hibernate off. `keep_awake: false` turns ignore-outbound on.
- Viewing a page must never wake a sleeping machine. `exec()` wakes it, so don't use it for status.
- Accounts without a payment card are limited to 2 machines. Check for a free slot before a create or a fork.

## Safe upgrades

This is the most dangerous code in the project. Keep this order.

**Rehearse on a fork**

1. Check there's a free machine slot.
2. Pause all live containers, including the collector.
3. Fork the machine.
4. Unpause the live containers, even if the fork failed.
5. On the fork, limit outbound access to the image registries.
6. Remove the fork's collector. It holds the live machine's token.
7. Unpause the fork's app, stop it cleanly, and pull the new version.
8. Block the fork's outbound access completely, start the app and run health checks.
9. Wait up to 24 hours for the user to confirm, then destroy the fork.

**Apply to the live machine**

1. Stop the app.
2. Save a checkpoint and wait until it's ready.
3. Pull and start the new version, then run health checks.
4. If they fail, restore the checkpoint and start the old version.
5. If they pass, destroy the fork.

Never touch the live version before the user confirms. A checkpoint restore discards everything written after it, so warn the user before any manual rollback.

## Security

We hold keys that can create and destroy other people's machines.

- Encrypt Boxd keys and service secrets with AES-256-GCM through Web Crypto. Use a new random IV each time and store the key version.
- Wrap the encrypted Boxd key again with `seal` from `@envilabs/crypto` (X25519 with ML-KEM-768), under a separate key. The library is 0.1 and unaudited, so never remove the AES layer or change its pinned version without checking the format.
- The master keys are Worker secrets in `apps/api`. Never put them in Neon, the repository or `apps/web`.
- Never log or return a key, token or secret, including inside error messages.
  - Only POST /api/connect may issue an enrollment code to its signed-in owner. Only successful direct redemption may deliver the per-tunnel token to the installer. Neither goes into logs, caches or workflow state.
  - The sole password exception is POST /api/credentials. Return only the declared initial admin password to the signed-in owner on explicit request with exact Origin and no-store. Read it directly from the running slot, never through a workflow, log or database.
- Every query on user data filters by user id. The sole exception is `packages/db/src/admin.ts`, which returns counts to the administrator and never an email, user id or typed name. Every new route needs a test proving another user is refused.
- Validate all input with Zod.
- Never build a machine command from user input. Commands are fixed in code, and values are passed safely.
- Browser WebSockets use a one-use ticket that expires in 30 seconds. Collector tokens can only send metrics for one machine, and only their hash is stored.
- Destroy only machines carrying Innkeep's label, and only after the user types the service name.
- Never show a new service's URL while its first visitor could claim the admin account.

## Dashboard

- Server components by default. Use `"use client"` only for charts, forms and live values.
- At most 100 KB of compressed JavaScript per page. The build fails above that.
- Stream slow data in behind a loading state. Never block the page on Boxd.
- Never cache one user's data where another user could get it.
- Live samples must not redraw the whole page.
- Charts are plain SVG or canvas. Don't add a chart library.
- Design: match the landing page. Follow the Workspace section of `DESIGN.md`. Metal, gradients and glow belong to the machine itself, never to rows, charts or settings.
- Every screen needs loading, empty, error and sleeping states, and must work on a phone.

## Service templates

Follow [Add a service](docs/templates.md). Each folder in `templates/` owns its Compose file, metadata, icon and setup fixture. Regenerate with `bun run apps/api/catalog.mts`. Run `make templates` separately on local Docker. Keep image references and probes out of the browser.

- Keep only the web container on the shared network. Generate slot secrets on the machine and preserve them through address changes and retries.
- Pin exact image versions. Never use `latest`.
- An app nobody has tested stays `access: owner`. Never publish one without a verified setup check.
- Include a health check path, and say whether the service must stay awake.
- Memory numbers must be measured on a real machine. If they haven't been, write `null`, never a guess.

## Code style

- No `any`. Use `unknown` and narrow it.
- Small functions with clear names. Comments explain why, not what.
- Handle errors where something useful can be done. Never swallow one silently.
- Migrations only go forward. Never edit one that has been merged.
- Ask before adding a dependency, and say what it costs in size.

## Tests

- Use the fake driver by default. Tests must not create real machines or spend credit.
- Tests against real Boxd are opt-in, use their own account, and always delete what they create.
- Always cover these cases:
  - Each create and upgrade step fails once and is retried. No machine is orphaned or created twice.
  - The fork fails while containers are paused. The live service unpauses.
  - An upgrade starts at the machine limit. It's refused before anything changes.
  - A broken version is rolled back with its data intact.

## Build order

Work on one phase at a time, and don't start the next until its check passes.

0. **Prove it:** a throwaway Worker creates, forks, checkpoints and restores a real machine.
1. **Foundation:** a saved key lists the user's real machines.
2. **First service:** one click gives a working n8n URL.
3. **Live metrics:** two tabs show the same values, and Memos can still hibernate.
4. **Safe upgrade:** a deliberately broken version rolls back with its data intact.
5. **Catalog and speed:** all three services pass create, upgrade and delete tests, within the size budget.
6. **Release:** a stranger creates a service without help.

**Current phase: 6.** The hosted dashboard, email sign-in and Boxd linking are live at innkeep.tech. A complete hosted run from sign-in to a working service still needs to pass. Update this line when a phase is finished.

## How to work

- For anything beyond a small fix, write a short plan first and wait for approval.
- Keep changes small and on one topic. Don't refactor unrelated code.
- Check the current Boxd and Cloudflare docs before using an API. Don't guess method names. Start at https://docs.boxd.sh/llms.txt and https://developers.cloudflare.com.
- If a Boxd behaviour isn't documented, test it on a throwaway machine and record the result in `docs/boxd-notes.md`.
- Ask before deploying, running a migration on a shared database, or creating or deleting real machines.
- When you finish, say what changed, what you tested and what you couldn't test.

## Public workspace services

- Keep the apex dashboard separate from service hosts. Only the private API resolves hostnames and handles setup credentials. Never forward setup cookies, log tickets or follow upstream redirects with credentials.
- A free address may be displayed behind the owner gate. Keep the default proxy private on port 65534. Only an exact named service slot with verified setup may become public. Keep other routes and all rehearsal forks private. Verify setup probes against pinned images before changing versions. Kuma database setup does not establish an administrator.
- Reserve custom names transactionally, including pending names. Verify the service-specific DNS target and certificate before routing. Remove managed hostnames on teardown. Send validated origins as file contents only. Reconcile the Compose project through Runner when the primary address changes.
- Follow the [deployment checklist](docs/deploy.md#public-service-addresses). Free addresses work without the optional API-only zone and certificate management secrets.
