# Boxd lifecycle proof

## Evidence

Local tests exercise the Worker handler and the lifecycle with a fake Boxd SDK. A Wrangler dry run bundles the web SDK. The local Workers runtime rejected an invalid bearer token and a request missing the machine names.

The live create, fork, checkpoint, restore and cleanup sequence remains unverified. Keep phase 0 open until a real run succeeds.

## Run locally

Use a dedicated, empty Boxd test account with two free machine slots and an API key scoped to its test organization. The proof can incur charges. Do not use a production key. Run only one proof at a time.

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
bun run dev
```

Keep the Worker on loopback. In another terminal at the repository root, confirm the exact names of the two temporary machines that will be created and deleted.

```sh
sed -n 's/^PROOF_TOKEN=/Authorization: Bearer /p' apps/api/proof/.dev.vars |
  curl --fail-with-body --header @- --json '{"destroy":["innkeep-proof","innkeep-copy"]}' http://127.0.0.1:8787/proof
```

A successful response has `stage` equal to `complete` and `cleanup` equal to `verified`. Check the test organization independently for remaining machines. Stop Wrangler, remove the temporary `apps/api/proof/.dev.vars` file created for this run and unset `PROOF_TOKEN`.

## What to check on failure

- An account or inventory failure occurs before allocation. Check the key scope, quota and regional availability.
- Once creation starts, cleanup looks for the confirmed names and a unique per-run Innkeep label. It retries and checks that the organization is empty. A missing label prevents automatic deletion.
- An interrupted request or unverified cleanup requires checking the Boxd console. Both machines request a 15-minute deletion timer when allocated. Confirm the machines have disappeared before retrying. Never remove a machine based on its name alone.
- A restore failure means the original marker could not be verified. Do not advance the build phase. Record only the failing stage and sanitized observations.

## API references

The [Boxd TypeScript SDK](https://docs.boxd.sh/reference/typescript-sdk.md) documents the web entry point, organization limits and regional lists. The [checkpoint guide](https://docs.boxd.sh/guides/checkpoints.md) describes in-place restoration. The [deletion timer guide](https://docs.boxd.sh/guides/delete-after.md) covers fork timers. The Worker uses Cloudflare's [fetch handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/fetch/).
