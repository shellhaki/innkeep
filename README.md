# Innkeep

Innkeep is a control plane for services on isolated Boxd machines. The [machine lifecycle proof](docs/boxd-notes.md) passed. The [internal API](docs/api.md) can save a Boxd key and list machines. Private n8n provisioning passed its live test. [Live metrics](docs/api.md#machine-metrics) passed a real Memos hibernation test. The [n8n upgrade rehearsal](docs/boxd-notes.md#safe-upgrade-verification) passed its rollback test. Dashboard work is on hold.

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

The [Boxd proof runbook](docs/boxd-notes.md) covers the opt-in test. It requires two free Boxd slots and can spend credit.
