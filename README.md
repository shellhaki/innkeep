# Innkeep

Innkeep manages isolated Boxd machines for n8n, Uptime Kuma and Memos. The [internal API](docs/api.md) provisions private services, streams machine metrics, rehearses upgrades on forks and requires owner confirmation for destructive operations. See the [verification notes](docs/boxd-notes.md) for live test results. Dashboard work is on hold.

## Local checks

Use Bun 1.5 and Node.js 24 or newer.

```sh
bun install --frozen-lockfile
bun run typecheck
bun run lint
bun run test
bun run build
```

The tests use a fake Boxd account. TypeScript checks unused code and control flow in the lint step. The build bundles the Worker with Wrangler in dry-run mode. None of these commands needs credentials or provisions infrastructure.

To include the database concurrency test, point DATABASE_URL and INNKEEP_TEST_DATABASE_URL at the same disposable local Postgres database. Run `bun run db:migrate`, then `bun run test`. The integration test uses randomly generated user IDs and removes its own rows.

## Live verification

The [Boxd proof runbook](docs/boxd-notes.md) covers the opt-in test. It requires two free Boxd slots and can spend credit.
