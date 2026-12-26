# Internal API

The Hono Worker is intended for a service binding. Public routes and preview URLs are disabled. A future dashboard server must authenticate its session before signing an internal request. Never forward a user-supplied identity or give signing credentials to a browser.

## Local setup

Use a disposable Postgres database. Set DATABASE_URL for migrations and CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_DB to the same URL for local Wrangler. Run `bun run db:migrate` and then `bun run dev`. The all-zero Hyperdrive ID is a local placeholder. Provision an actual Hyperdrive binding to Neon before deployment.

Set two independent secrets in the ignored local file `apps/api/.dev.vars`.

- SERVICE_SECRET is a random signing secret of at least 32 characters shared with the trusted dashboard server.
- KEYRING is a JSON string with a positive integer `active` and a `keys` object mapping version numbers to standard base64-encoded 32-byte random keys. Only the API Worker receives it. Keep previous versions until all records have been re-encrypted.

## Requests

Both endpoints require an HS256 bearer JWT signed with SERVICE_SECRET. Set issuer to `innkeep-web`, audience to `innkeep-api`, subject to the authenticated user's UUID and expiration to at most 60 seconds from issue. Use lowercase UUIDs in paths.

| Method | Path | Result |
| --- | --- | --- |
| PUT | /users/:id/boxd | Accepts a JSON object with an apiKey field. Validates inventory access before replacing the encrypted record. Returns 204. |
| GET | /users/:id/machines | Returns a machines array of id, name, status, region and isolated. Returns 404 when unconnected. |

A mismatched subject returns 403. A Boxd failure returns 502. Neither endpoint returns upstream errors, keys or ciphertext. Listing uses inventory only and never executes commands on a machine.

## Provisioning n8n

POST `/users/:id/services/n8n` with a fresh UUID in the Idempotency-Key header. Reuse it when retrying the same request. A 202 response identifies the service. A 503 during dispatch means retry with the same key. Replacing the Boxd connection is blocked while setup or cleanup is active.

GET `/users/:id/services/:serviceId` returns the state and completed steps. Only a ready service includes a URL. Provisioning requires an isolated, unshared machine with Boxd sign-in explicitly enabled on its only HTTPS route. The owner signs into Boxd to complete n8n setup. Anonymous webhook delivery is unavailable on this private route.

The machine starts with a one-hour deletion timer. The workflow clears it after successful readiness checks. On failure it records cleanup_required, locates the machine by its unique service label and generated name, and checks deletion before marking the service failed. Check Boxd and the job record if cleanup_required persists.

Local verification used Wrangler Workflows, temporary Postgres and both fake and real Boxd machines. See the [live test results](boxd-notes.md).

## Machine metrics

Set METRICS_ORIGIN only when the API has an HTTPS origin reachable from Boxd. Without that setting provisioning skips the collector. When enabled, provisioning waits for the first accepted sample before marking the service ready. Only the sample endpoint needs to be exposed to collectors. The collector generates a 256-bit token on the machine. The workflow registers its SHA-256 hash in the machine's Durable Object. The plaintext stays in a restricted file on the machine.

The Linux collector samples aggregate CPU utilization and used and total memory every five seconds. It sends a bearer-authenticated POST to `/metrics/:machineId/samples`. The Durable Object validates each sample, adds a server timestamp, stores the latest sample and broadcasts it to connected sockets. No database writes occur on the sample path.

For each connection, generate a fresh 32-byte random ticket encoded as lowercase hexadecimal. Register it through the authenticated POST `/users/:id/metrics/:machineId/ticket` in the X-Innkeep-Ticket header. Only an owner with a ready service can register one. Connect to `/metrics/:machineId/live` within 30 seconds using WebSocket subprotocols `["innkeep.v1", ticket]`. The server selects innkeep.v1 and consumes the ticket. Avoid logging request headers. A reconnect needs a new ticket. The first message may be a stored sample, so use its at timestamp to detect stale data.

Local Wrangler verification used a fake Boxd account, a simulated collector, temporary Postgres and two WebSocket clients. Both clients received identical data. Reused tickets and writes to a different machine were refused. A third connection recovered the latest sample. A separate [live Memos test](boxd-notes.md) confirmed delivery and sleep. Hosted Durable Object hibernation remains unverified.
