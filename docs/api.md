# Dashboard and internal API

The public dashboard Worker serves the static export in live mode and forwards allowed requests through a service binding to the private Hono Worker. The standalone export retains the sample workspace. The gateway rejects cross-origin mutations and WebSocket upgrades and does not expose the internal signed routes.

## Dashboard sessions

POST `/api/code` with an email address and POST `/api/verify` with the address and six-digit code. Codes expire after ten minutes and allow five attempts. Verification creates a seven-day Secure, HttpOnly, SameSite=Strict session. POST `/api/logout` revokes it. Send JSON with Content-Type application/json for mutations.

PUT `/api/boxd` with apiKey and confirm set to true after explicit consent. The server verifies the Boxd account ID and encrypts the key. Each account can link to only one account on the other side. Replacing the key requires the same Boxd identity.

GET `/api/inventory` returns provider status for the signed-in user’s managed machines. GET `/api/logs/:machine/:service/:source` reads up to 300 lines per container (128 KiB total) for one service from its machine. The source is `install` for the image download and startup output, or `runtime` for what the app writes. It returns `state` as ready, asleep or missing, checks the machine status before running a command so it never wakes a sleeping machine, and stores nothing. GET `/api/workspace` returns managed machines, services and activity. POST `/api/workspace` accepts [validated commands](../apps/api/src/hosts.ts). Use the latest machine revision for changes. Removal requires the exact service name and machine deletion requires an empty machine and exact machine name. Each service has its own Compose project, port and storage. Rehearsal uses a fork. Applying an upgrade requires confirmation and pauses the target service. Recovery restores that service’s files and volume. The whole-machine recovery instructions below apply only to the legacy signed API.

Workspace installs accept n8n, uptime-kuma, memos, gitea and umami. The server refuses reserved Docker, host and helper names (400) and machines below the template minimum (409). Only the web container joins the machine’s shared network. Use `http://<service-name>:<web-port>` from another app on that machine. If a legacy name is reserved, use the returned `privateName` instead. Start or restart existing services to join. Runtime logs include container names. Only n8n, Uptime Kuma and Memos have upgrade pairs. Multi-container upgrades are unavailable.

Each workflow step runs one attempt in the Runner Durable Object, because Workers Free allows only 50 external requests per Workflow instance. The machine ID is saved as soon as Boxd allocates it. A failed job keeps `job.failed` and a fixed `job.reason`. Reading the workspace also marks a job as failed when its workflow errored or was terminated without recording a result, so the owner can retry. A service on a machine already deleted from Boxd can still be removed.

Register a fresh ticket via POST `/api/metrics/:machineId/ticket` with X-Innkeep-Ticket before each WebSocket connection. Use the metrics protocol below.

## Local setup

Use a disposable Postgres database. Set DATABASE_URL for migrations and CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_DB to the same URL for local Wrangler. Run `bun run db:migrate` and then `bun run dev`. The all-zero Hyperdrive ID is a local placeholder. Provision an actual Hyperdrive binding to Neon before deployment.

Set the following variables in the ignored local file `apps/api/.dev.vars`.

- SERVICE_SECRET is a random signing secret of at least 32 characters used for code verification and legacy internal requests.
- RESEND_API_KEY and EMAIL_FROM enable email delivery. Use a verified sender address.
- KEYRING is a JSON string with a positive integer `active` and a `keys` object mapping version numbers to standard base64-encoded 32-byte random keys. Only the API Worker receives it. Keep previous versions until all records have been re-encrypted.
- QUANTUM_KEYRING has the same shape. Its 32-byte values are private keys for the post-quantum layer around each encrypted Boxd key. Losing either keyring makes saved Boxd keys unreadable.

After adding a new active QUANTUM_KEYRING version and deploying the API, run `make reseal` to move every saved key to it. It is safe to repeat and never decrypts a Boxd key.

## Legacy signed requests

All /users routes require an HS256 bearer JWT signed with SERVICE_SECRET. Set issuer to `innkeep-web`, audience to `innkeep-api`, subject to the authenticated user's UUID and expiration to at most 60 seconds from issue. Use lowercase UUIDs in paths.

| Method | Path | Result |
| --- | --- | --- |
| PUT | /users/:id/boxd | Accepts a JSON object with an apiKey field. Validates inventory access before replacing the encrypted record. Returns 204. |
| GET | /users/:id/machines | Returns a machines array of id, name, status, region and isolated. Returns 404 when unconnected. |

A mismatched subject returns 403. A Boxd failure returns 502. Neither endpoint returns upstream errors, keys or ciphertext. Listing uses inventory only and never executes commands on a machine.

## Catalog and service lifecycle

GET `/users/:id/catalog` returns the three legacy templates, pinned versions and keepAwake settings. GET `/users/:id/services` lists the caller's services. Both reads avoid executing commands on machines.

| Template | Previous image version | Provisioned version | Idle policy |
| --- | --- | --- | --- |
| n8n | 2.50.19 | 2.50.20 | Keep awake |
| uptime-kuma | 2.5.12 | 2.5.13 | Keep awake |
| memos | 26.11.2 | 26.11.3 | Hibernate after 15 minutes, ignore outbound traffic |

POST `/users/:id/services/:kind` with a fresh UUID in the Idempotency-Key header. Use the template name as kind. A 202 response includes the service ID and generated name. Reuse the same key for retries, including after a 503. Reusing a key across templates returns 409.

GET `/users/:id/services/:serviceId` returns the state and completed steps. Only a ready service includes a URL. The machine is isolated and unshared. Its sole HTTPS proxy requires Boxd sign-in before the application starts. This keeps initial setup private and also restricts public webhook and status page access.

The machine starts with a one-hour deletion timer. The workflow clears it after successful readiness checks. A failed setup enters cleanup_required until the labeled machine has been removed. Check the job and Boxd inventory if this persists.

DELETE `/users/:id/services/:serviceId` permanently removes the machine and its data. Require the owner to type the exact generated service name. Send a JSON object with only the name field. An active upgrade or a mismatched name returns 409. The service enters deleting before the driver checks the recorded machine identity and label. Deletion clears metrics, revokes credentials and closes connected sockets. A 204 response is safe to replay. After a 503 retry with the same service ID and name. A repeated failure needs an ownership and inventory check. Key replacement is blocked while provisioning, cleanup, deletion or an upgrade is active.

## Machine metrics

Set METRICS_ORIGIN only when the API has an HTTPS origin reachable from Boxd. Without that setting provisioning skips the collector. When enabled, provisioning waits for the first accepted sample before marking the service ready. Only the sample endpoint needs to be exposed to collectors. The collector generates a 256-bit token on the machine. The workflow registers its SHA-256 hash in the machine's Durable Object. The plaintext stays in a restricted file on the machine.

The Linux collector samples aggregate CPU utilization and used and total memory every five seconds. It sends a bearer-authenticated POST to `/metrics/:machineId/samples`. The Durable Object validates each sample, adds a server timestamp, stores the last five minutes and broadcasts it to connected sockets. No database writes occur on the sample path.

For each connection, generate a fresh 32-byte random ticket encoded as lowercase hexadecimal. Register it through the authenticated POST `/users/:id/metrics/:machineId/ticket` in the X-Innkeep-Ticket header. Only an owner with a ready service can register one. Connect to `/metrics/:machineId/live` within 30 seconds using WebSocket subprotocols `["innkeep.v1", ticket]`. The server selects innkeep.v1 and consumes the ticket. Avoid logging request headers. A reconnect needs a new ticket. The stored samples arrive first, oldest to newest, so use the at timestamp to detect stale data.

Local Wrangler verification used a fake Boxd account, a simulated collector, temporary Postgres and two WebSocket clients. Both clients received identical data. Reused tickets and writes to a different machine were refused. A third connection recovered the latest sample. A separate [live Memos test](boxd-notes.md) confirmed delivery and sleep. Hosted Durable Object hibernation remains unverified.

## Service upgrades

Each release pair in the catalog is pinned by image digest. A service already running the current provisioning template has no newer candidate configured. The worker checks the source image before pausing containers. Clients cannot supply image references or commands.

Use the same authenticated user identity as provisioning. All paths below are relative to `/users/:id/services/:service/upgrades`.

| Request | Behavior |
| --- | --- |
| POST to the base path | Supply a UUID Idempotency-Key. Reuse it on dispatch failure. Returns the job ID and state. |
| GET /:upgrade | Read state, pinned target, confirmation deadline and whether the job can be confirmed. |
| POST /:upgrade/confirm | Authorize this rehearsed job only. Returns 202 for delivery to the Workflow. Poll the job for the final outcome. |

The source containers pause briefly for the fork. A successful rehearsal opens a 24-hour confirmation window. Without confirmation the job expires and removes the fork. Before confirming, stop external writes and plan for downtime. Recovery from a failed upgrade rewinds the entire machine to the checkpoint and discards writes made after it.

A failed rehearsal leaves the source version in place. A rolled_back result means the checkpoint was restored and the previous image passed readiness. A recovery_required result blocks further upgrades and key replacement. Inspect the last completed step and the labeled machines before intervening. Checkpoints are retained on the source. Never restore a checkpoint manually without accounting for data written since capture.

## Development deployment

Follow the [release instructions](deploy.md#check-and-deploy). The API deploy script creates or validates the innkeep-api-dev Hyperdrive configuration using DATABASE_URL. It sets METRICS_ORIGIN to https://innkeep.tech and checks all four Worker secrets. The innkeep-dashboard-dev gateway uses a service binding to the API. The API has no public Worker URL.

API deployment exit codes 1 through 4 indicate secret validation, Hyperdrive setup, deployment and binding verification failures respectively. Check existing resources before retrying. A failed deployment does not reverse database migrations.

## Hosted workspace addresses

These routes serve the multi-service workspace. The earlier signed single-service API retains its separate private proxy contract.

- GET `/api/workspace` returns each service’s `free`, `published`, `customDomains` and optional `domains` with name and status. The running service’s `url` uses its first active custom hostname or the free address. No machine proxy URL or Cloudflare identifier is needed by the dashboard.
- POST `/api/open` registers a browser-generated random UUID `ticket` with `machine` and `service` for the signed-in owner. A 204 permits one form POST of `ticket` to `https://<free>/.innkeep/open` from the apex within 30 seconds. The credentialed CORS exchange returns 204 and sets a 30-minute Secure, HttpOnly host-only cookie. Only hashes are stored. Reopen from the dashboard if setup times out.
- During setup, the private API supplies the [Boxd member credential](https://docs.boxd.sh/guides/proxy-sign-in.md) only for validated Boxd origins. Boxd consumes the Authorization header during this window. An organization key cannot authorize setup. Other visitors receive 403. Opening the app starts a bounded workflow that checks n8n’s `/rest/settings` user management flag, Memos’ `/api/instance/profile` setup flag or Kuma’s Socket.IO `needSetup` acknowledgement. Those three checks require an explicit false. Gitea requires an active admin in the machine-local user list. Umami requires a completed password rotation and explicit rejection of the default login. The owner receives a retrieval command in `setupHint`. See [template setup](templates.md). The job updates ORIGIN, reconciles Compose and checks health before disabling auth on that named route. Subsequent requests forward application Authorization unchanged.
- POST `/api/workspace` accepts `bind`, `check` and `unbind` as actions with machine, revision, service and lowercase domain. The service must be published and running. A 202 starts the job. Invalid input returns 400, another owner’s machine 404, stale revisions or reserved domains 409 and missing provider configuration 503. Up to ten names can be reserved per service. Pending names are unique too.
- DNS must expose an exact CNAME to this service’s free hostname. Check now refreshes status through waiting for DNS, issuing certificate, active or problem. Cloudflare hostname and certificate must both be active. Removal deletes provider records before dropping the service. See [zone setup](deploy.md#public-service-addresses).

The gateway sends non-apex traffic through the private service binding. One indexed lookup joins the hostname to its owner and machine. Published traffic needs one streaming upstream fetch, including WebSocket upgrades. Redirects pass through unchanged. Assets and webhooks consume Worker requests too. Monitor the Free daily request budget before hosting busy applications.

### Machine size

POST `/api/workspace` with `{"action":"resize","machine":"dev","revision":"<current UUID>","vcpu":2}`. Sizes 1, 2, 4 and 8 provide 4 GiB per vCPU. A 202 starts a job. Invalid sizes return 400, unknown or other users’ machines 404, stale or conflicting changes 409 and unsafe reductions 422. Reductions require room for the last 30 seconds’ most recent reading (or installed non-stopped catalog estimates) plus 512 MiB for Linux and Docker. Running machines restart, sleeping machines wake first and stopped machines take the new size on next start. Check the workspace for the confirmed size and any recovery failure.

## Own servers

POST `/api/connect` with the signed-in session, same Origin and `{"name":"studio"}`. The no-store response contains a single-use code scoped to that user and machine. Only its hash is saved. No Cloudflare resources exist at this point. The dashboard displays a command using GET `/connect.sh`, a public installer with no embedded credentials.

The installer uses two cookie-free JSON POSTs. Browser-originated writes are rejected. POST `/connect/redeem` supplies the code, connector key and metrics token. Atomic redemption expires after 15 minutes. The response is the individual tunnel token. POST `/connect/finish` supplies the machine id and connector key. A successful hardware probe activates the machine and returns 204. A retry is safe if the response was lost. Failed connections expire after ten minutes and are cleaned up by an alarm every five minutes.

GET `/api/workspace` keeps `connected` specific to Boxd. Own machines include `memory` in MiB and a remote id beginning with `own-`. Inventory checks each connector and returns `running` or `offline`. The existing workspace delete action disconnects an empty server after exact name confirmation. It never requests provider deletion. Activity records the local uninstall command when the server was unreachable.

Migration 012 adds server ownership and a separate connector table. Install the API and gateway together after migration and token setup. See [server requirements and recovery](own-machine.md).

## Administrator

The page at `/admin` shows totals for the whole installation. It has its own sign-in and its own cookie. A user session never opens it, and an administrator session never opens a workspace.

- POST `/api/admin/login` with `username` and `password`. A 204 sets a 12-hour Secure, HttpOnly, SameSite=Strict cookie. A wrong sign-in returns 401, ten attempts in an hour from one address return 429, and an installation without `ADMIN_USERNAME` and an `ADMIN_PASSWORD` of at least 16 characters returns 503. Changing either value ends every administrator session.
- GET `/api/admin/stats` returns counts of users, machines, services by phase and agents, machine hours, 30 days of growth and the last ten events. It never returns an email, a user ID or a name somebody typed. Live CPU and memory come from the last stored reading of the first 100 machines, so opening the page never wakes one.
- POST `/api/admin/logout` ends the session.

Machine hours run from a Boxd machine's creation to its deletion and include time asleep. They are not a Boxd bill.
