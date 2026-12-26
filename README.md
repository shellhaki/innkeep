# Innkeep

Innkeep is a control plane for services on isolated Boxd machines. It is in the [machine lifecycle proof](docs/plan.md) phase. The dashboard and product API are pending.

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

## Live verification

The [Boxd proof runbook](docs/boxd-notes.md) covers the opt-in test. It requires an empty, dedicated Boxd test account and can spend credit.
