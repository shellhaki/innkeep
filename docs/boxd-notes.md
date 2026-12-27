# Boxd lifecycle proof

## Evidence

Local tests exercise the Worker handler and the lifecycle with a fake Boxd SDK. A Wrangler dry run bundles the web SDK. The local Workers runtime rejected an invalid bearer token and a request missing the machine names.

On 2026-12-27 the local Worker completed a real run using SDK 0.3.11. With explicit permission it recorded one existing machine, created an isolated source and fork, and verified that the fork retained the original marker after the source changed. Restoring the ready checkpoint recovered the original marker. The Worker removed both temporary machines. A separate all-region list confirmed the original machine ID was the only one left and quota usage returned to one.

## Run locally

Use a dedicated, empty Boxd test account with two free machine slots and an API key scoped to its test organization. The proof can incur charges. Do not use a production key. Run only one proof at a time. The default requires zero existing machines. Only with explicit permission, set `PROOF_EXISTING_COUNT=1` in the local variables file to protect one existing machine by ID. A name collision aborts the run.

Set the key in the shell through a secret manager. In zsh, this also works without putting its value in shell history.

```sh
read -rs 'BOXD_TEST_KEY?Test account API key: '
PROOF_TOKEN=$(openssl rand -hex 32)
(
  umask 077
  set -C
  printf 'BOXD_TEST_KEY=%s\nPROOF_TOKEN=%s\n' "$BOXD_TEST_KEY" "$PROOF_TOKEN" > apps/api/proof/.dev.vars
)
unset BOXD_TEST_KEY
bun run proof:dev
```

Keep the Worker on loopback. In another terminal at the repository root, confirm the exact names of the two temporary machines that will be created and deleted.

```sh
sed -n 's/^PROOF_TOKEN=/Authorization: Bearer /p' apps/api/proof/.dev.vars |
  curl --fail-with-body --header @- --json '{"destroy":["innkeep-proof","innkeep-copy"]}' http://127.0.0.1:8787/proof
```

A successful response has `stage` equal to `complete` and `cleanup` equal to `verified`. Check the test organization independently for remaining machines. Stop Wrangler, remove the temporary `apps/api/proof/.dev.vars` file created for this run and unset `PROOF_TOKEN`.

## What to check on failure

- An account or inventory failure occurs before allocation. Check the key scope, quota and regional availability.
- Once creation starts, cleanup looks for the confirmed names and a unique per-run Innkeep label. It retries and checks that the inventory and quota match the initial state. A missing label prevents automatic deletion.
- An interrupted request or unverified cleanup requires checking the Boxd console. Both machines request a 15-minute deletion timer when allocated. Confirm the machines have disappeared before retrying. Never remove a machine based on its name alone.
- A restore failure means the original marker could not be verified. Do not advance the build phase. Record only the failing stage and sanitized observations.

## API references

The [Boxd TypeScript SDK](https://docs.boxd.sh/reference/typescript-sdk.md) documents the web entry point, organization limits and regional lists. The [checkpoint guide](https://docs.boxd.sh/guides/checkpoints.md) describes in-place restoration. The [deletion timer guide](https://docs.boxd.sh/guides/delete-after.md) covers fork timers. The Worker uses Cloudflare's [fetch handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/fetch/).

## Saved key verification

On 2026-12-27 the local API Worker used a disposable PostgreSQL 18 database through Wrangler's local Hyperdrive binding. Running the migration twice succeeded. An authenticated PUT saved the supplied key, and a later GET returned the original machine ID. A different user received 403 for the owner's route and 404 for their own unconnected account. The database dump contained the encrypted row and no plaintext key. The temporary database was removed. Hosted Hyperdrive and Neon remain untested.

## Private n8n verification

On 2026-12-27 the local API and Workflow provisioned one isolated, unshared machine running n8n 2.50.20. The test checkout kept the one-hour expiry active and reserved deletion for explicit cleanup. Production provisioning clears the timer on success. This test did not exercise cancellation of the timer.

The default proxy required Boxd sign-in and forwarded to port 5678. Anonymous GET requests to /, /setup and /rest/owner/setup returned 302 to app.boxd.sh. The machine-local readiness endpoint returned 200 with status ok and the root returned 200. No owner account was claimed. Docker reported 441.4 MiB for the idle container in one sample. This is insufficient for a sizing recommendation.

The workflow reached ready. Reusing the idempotency key returned the same service ID. The standard cleanup driver deleted the labeled machine and an independent all-region inventory matched the single pre-existing machine ID. The initial run used the default retry backoff. Fixed five-second intervals now avoid increasingly long waits while pulling the image.

## Live metrics and Memos sleep

On 2026-12-27 a temporary isolated Boxd machine ran Memos 26.11.3 and the compiled Linux collector. The local health endpoint returned Service ready. Anonymous HTTPS requests redirected to Boxd sign-in. A temporary HTTPS tunnel forwarded only sample submissions for that machine to the local Wrangler API. The test registered the machine and collector hash in a disposable database and Durable Object through a local test harness. Deployment to hosted Cloudflare was outside this check.

Two Chromium tabs connected with separate tickets and received 15 identical live samples. With outbound traffic ignored and a 60-second test idle timer, Boxd reported hibernated while both sockets stayed open. No more samples arrived during the next 13 seconds. A third tab received the last stored sample and Boxd still reported hibernated. Only inventory calls were used to observe sleep.

Boxd's standby and hibernation timers are independent. During provisioning both timers are disabled. n8n stays awake. The Memos driver enables a 15-minute idle hibernation timer on retention and ignores outbound traffic. The test kept the deletion timer active and used the shorter hibernation interval. The Memos catalog endpoint remains phase 5 work.

The temporary machine, local database and tunnel were removed. An all-region inventory confirmed only the original machine remained.

## Safe upgrade verification

On 2026-12-27 a disposable isolated n8n 2.50.19 machine and its fork exercised the pinned 2.50.20 candidate. The source resumed after capture. A Docker registry download used production.cloudfront.docker.com. Restarting the fork's Docker daemon after stopping the old container avoided stalled connections inherited from the source. The fork carried no live collector in this test.

Boxd permits host-bound secret destinations in addition to its allowlist. The driver also blocks forwarded traffic on the fork before unpausing the copied app. The first attempt's output firewall blocked management replies. That fork was deleted. The replacement allowed loopback and replies to inbound traffic, kept new outbound connections blocked, and ran the candidate in Docker network mode none with no published ports. The internal readiness check passed.

The live driver test used a harness to confirm only the disposable fixture. After a ready checkpoint, the test changed a marker in the n8n volume and stopped the candidate to force the health check to fail. Recovery restored the previous image digest, readiness and the saved marker. Both temporary machines were removed. The final all-region inventory matched the original single machine ID.

Separately, local Wrangler Workflows and disposable Postgres with a fake machine driver exercised dispatch, confirmation, repeated requests, cross-user refusal and completion. The live driver and API checks were separate. Hosted deployment, a full 24-hour wait and an upgrade with an active collector were not exercised.

## Phase 5 catalog verification

On 2026-12-27 local Wrangler Workflows and disposable Postgres drove the internal API against real Boxd machines. The test checkout provisioned the previous pinned versions and kept automatic expiry enabled on the temporary machines. The API created each private service, rehearsed the target on a restricted fork, confirmed the test job, applied it after checkpointing and removed the fork. Each resulting container matched the expected digest. Anonymous HTTPS requests redirected to Boxd sign-in.

| Service | Upgrade | Observed container memory |
| --- | --- | --- |
| n8n | 2.50.19 → 2.50.20 | 760.7 MiB |
| Uptime Kuma | 2.5.12 → 2.5.13 | 144.3 MiB |
| Memos | 26.11.2 → 26.11.3 | 16.16 MiB |

Each memory value is one Docker stats sample after the upgrade on an otherwise idle service. The template memory_mb field records this observation rounded to decimal MB. These readings are not minimum RAM requirements or peak usage estimates.

The API refused deletion with incorrect names, other user identities and active upgrades. Correct owner confirmations removed all three temporary services. Repeated deletion returned 204. An independent all-region list matched the original single machine ID. A separate Postgres test raced upgrade reservation against deletion for each template and verified that only one could proceed.

This run excluded the optional collector and hosted Cloudflare deployment. Dashboard JavaScript has no measurable page bundle until the UI exists.

## Docker Swarm

On 2026-12-28 a 2 vCPU machine ran Docker 29.1.3 on kernel 6.18.0-boxd6. A one-node Swarm that advertises 127.0.0.1 starts, creates overlay networks and survives a reboot. The kernel has no IPVS and no module for it, so a service's virtual address is unreachable. Services with `--endpoint-mode dnsrr` work. Boxd's proxy keeps an incoming X-Forwarded-Host header, adds one when it is missing, and replaces X-Forwarded-For. See [Dokploy](dokploy.md).

## Reboots

Checked on 2026-12-28. Boxd orders `docker.service` after `multi-user.target`. A unit with `After=docker.service` and `WantedBy=multi-user.target` is therefore part of a loop, and systemd skips it at boot without marking it failed. Use `WantedBy=docker.service`.

`boxd machine reboot` does not stop containers cleanly. By default gVisor keeps its scratch file inside the container's own files. The file stays behind, and the container then fails to start with "already has a filestore file". Innkeep installs `runsc` with `--overlay2=root:dir=/var/lib/ik-gvisor`, which avoids this. An agent container came back with its files after two reboots.
