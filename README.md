# Innkeep

Innkeep lets you create a Boxd machine and run multiple services on it. Sign in by email, link your Boxd account once, then install n8n, Uptime Kuma, Memos, Gitea or Umami. The dashboard shows machine metrics and service activity. You can rehearse eligible upgrades on a fork before applying them. See the [API contract](docs/api.md) and [previous live checks](docs/boxd-notes.md).

Use **Domains → Private address** to connect services on the same machine. Start or restart existing apps once to join the network. Gitea and Umami have setup instructions on the service page. Upgrades are available for the original three apps. See [Add a service](docs/templates.md) for the format, setup gates and local Docker checks.

## Landing page

Run `bun run dev:web` to open the landing site locally. The API has its own `bun run dev` command. The page uses local assets and native browser controls. It needs no credentials.

`bun run --cwd apps/web build` writes the static site to `apps/web/out`. The export replaces default hydration scripts with separate budgeted entry points. The small scene loader imports Three.js on capable desktops when artwork enters view. Landing controls work without JavaScript. The signup link opens Boxd, where visitors can claim credits. See the [design spec](DESIGN.md) for layout and identity rules.

## Dashboard preview

Open `/machines` from the landing page. Each machine has its own address, such as `/machines/production/services`. The `_redirects` file serves these paths from one static page. The preview uses sample data stored in session storage and never accepts API credentials. Select Settings → Start from scratch to connect a sample account, create a machine and add services inside it. A machine can host several services and must be empty before deletion. Restore examples to rehearse an upgrade on the automation service, test rollback or confirm the upgrade. Closing the tab ends that session.

The dashboard renders through Next.js during development. The hosted static build uses a standalone React entry point with the same dashboard component. The export checks the compressed JavaScript budget.

## Development release

Run these commands from the repository root. Use Bun 1.5, Node.js 24 or newer and local Postgres on localhost port 5432 with permission to create and drop databases.

```sh
make setup
make check
```

The checks run TypeScript and lint, apply migrations twice to a disposable local database, run Vitest, build the site and dry-run the Workers. They use simulated providers. The database is removed on exit.

For deployment, authenticate Wrangler with one Cloudflare account managing the active innkeep.tech zone. Use the Envi CLI with access to the innkeep project. Run `make connect` once if this checkout has no Envi project link. Check the ignored `envi.toml` points to innkeep and default, and confirm that DATABASE_URL targets development. Fill EMAIL_FROM with a plain sender address on a [verified Resend domain](https://resend.com/docs/dashboard/domains/introduction) and RESEND_API_KEY with a sending key. Keep the existing KEYRING, QUANTUM_KEYRING and SERVICE_SECRET.

```sh
make connect
make deploy
```

`make deploy` reruns checks, applies forward-only migrations to the development database, deploys the private API, publishes the dashboard gateway at https://innkeep.tech and verifies that anonymous workspace access returns 401. The gateway is publicly reachable. Anyone who can receive a sign-in code can register and link their own Boxd account. The existing Pages sandbox is separate.

Use `make help` for individual stages. Run `make verify` again after custom domain propagation if necessary. Verify email delivery, sign out and back in to check the permanent link, then test two services on one disposable machine. Confirm that removing one leaves the other reachable and that metrics reconnect after a reload. Creating machines and rehearsing upgrades can spend Boxd credit.

## Live verification

The [Boxd proof runbook](docs/boxd-notes.md) covers the separate opt-in provider test. It requires two free Boxd slots and can spend credit.

## Public service addresses

The hosted workspace gives each service a stable name such as `memos-42fc8e.innkeep.tech`. New names use the app’s short label and six random characters. Migration 009 changes existing Kuma and Memos addresses only when there are no custom domains, including pending ones. Let jobs finish first and update bookmarks afterwards. n8n webhook addresses and custom domain targets stay unchanged. Use **Set up admin account** to create its first administrator. The application controls sign-in after setup. Its named Boxd route also becomes publicly reachable, so put access controls in the application.

Before the first release with migration 008, let outstanding machine jobs finish. Keep the existing apex custom domain and API service binding.

1. In Cloudflare DNS for `innkeep.tech`, add an AAAA record named `*` with value `100::`, proxy enabled and TTL Auto. Check Universal SSL covers `*.innkeep.tech`. Keep the apex record unchanged.
2. Review existing Workers Routes for conflicts. The gateway configuration assigns the zone-wide route `*/*` to `innkeep-dashboard-dev` on deployment. This catches both service names and customer hostnames. More specific routes take precedence. Reserve explicit routes for unrelated proxied applications before enabling the catch-all. Unknown names return 404. Bypass any custom cache-everything rules for app traffic.
3. Optionally enable Cloudflare for SaaS under SSL/TLS → Custom Hostnames. Add a separate proxied AAAA record `fallback` pointing at `100::`. Set `fallback.innkeep.tech` as the fallback origin and wait for Active. The [Worker handles fallback traffic](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/).
4. For custom domains, create a [zone API token](https://developers.cloudflare.com/api/custom-hostnames/methods/create/) restricted to innkeep.tech with Zone → SSL and Certificates → Edit (read/write). Put it in `CF_API_TOKEN` and the zone overview’s Zone ID in `CF_ZONE_ID` for the API deployment. Neither secret belongs in the gateway. For [your own servers](docs/own-machine.md), also set `CF_ACCOUNT_ID` and grant the API token **Account → Cloudflare Tunnel → Edit** on that account and **Zone → DNS → Edit** on innkeep.tech. Use the [tunnel API guide](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel-api/) and enable the five-minute cleanup trigger. Omit these settings for Boxd free addresses only. Keep them available until all managed custom hostnames have been removed.
5. Follow the development release procedure above. Open each existing service once from its dashboard to verify its owner and update its origin. In a signed-out browser check that setup is private, then verify public access after creation of the app administrator. Check a webhook and a live WebSocket connection.

For a customer domain, finish setup, open **Domains → Add domain**, and enter a subdomain. Create one DNS-only CNAME using the displayed name and free service hostname as target. Disable flattening for this record. Select **Check now** after DNS propagates to start HTTP certificate validation, and again until active. Remove the CNAME when disconnecting. The first active domain is primary. Switching it can restart the service. The free address remains valid.
