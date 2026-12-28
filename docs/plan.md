# Innkeep build plan

Work through one phase at a time. Push each verified milestone. Keep the dashboard on hold until design references arrive.

## 0. Prove the machine lifecycle

1. Verify the Boxd web SDK and Workers runtime against current documentation.
2. Run a disposable Worker locally with a fake account first. Check available slots, create an isolated machine, write a marker, fork it and read the marker on the fork.
3. Checkpoint the original, wait for readiness, change the marker, restore and verify the original value. Always clean up both machines. Exercise failures and ambiguous responses with a fake driver.
4. With explicit approval, repeat on a dedicated Boxd account and record the result in docs/boxd-notes.md. Advance only after verifying the restored data and cleanup.

## 1. Foundation

Add a Hono API, user-scoped SQL migrations and versioned AES-GCM key storage. Verify a saved Boxd key lists only its owner's machines without waking them.

## 2. First service

Provision isolated n8n through retryable Workflow steps. Verify private setup, health and ownership before revealing the URL. Test failure recovery at each step.

## 3. Live metrics

Send authenticated collector samples to a hibernating Durable Object per machine. Verify two subscribers agree, tickets expire and idle Memos sleeps.

## 4. Safe upgrade

Rehearse on a restricted fork, resume live containers on every path and require confirmation. Checkpoint before applying. Verify a broken release restores the original data and version.

## 5. Catalog and speed

Verify pinned n8n, Uptime Kuma and Memos templates across create, upgrade and guarded delete. Measure memory on real machines. Check the 100 KB compressed page budget once dashboard work is authorized.

## 6. Release

Verify a new user can connect Boxd and launch a service without assistance. Document deployment and recovery.

## Your own server

1. Prove Worker SSH compatibility and tunnel streaming locally. Keep SSH sign-in separate until its dependency is approved.
2. Support one-command enrollment without Boxd. Reuse the service driver, authenticate the connector on every request, bind published ports to loopback and verify setup before publication. Use a dedicated Docker namespace. Disconnect only empty machines and preserve unrelated resources.
3. Before release, verify the managed tunnel and gateway with a real disposable server, including reboot, SSE, WebSockets, uploads and failed enrollment cleanup. See [the server guide](own-machine.md).
