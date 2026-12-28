# Connect your own server

Sign in to Innkeep, select **Add machine → Your own server**, name the machine and choose **Get command**. Run the displayed command on that server. Keep the command private. It authorizes one connection to your account for 15 minutes and can remain in shell history. If the command expires, request another. A Boxd account is optional.

**Docker access gives Innkeep root access to the server.** Only connect machines you administer and trust Innkeep to manage. The connector can execute commands as the dedicated `innkeep` user, which belongs to the Docker group. Protect the API, keyrings, DNS and tunnel administration credentials accordingly.

## Requirements

- x86-64 Ubuntu 22.04+ or Debian 12+, running systemd. Install curl, OpenSSL and CA certificates first. Use root or sudo. Provide at least 2 GiB free under /opt and additional space for Docker images and app data.
- Local Docker Engine 28+ and Compose 2.24+. Older Docker versions may expose loopback publications on the local network. Upgrade an existing engine yourself to avoid interrupting unrelated containers. On a clean server the script installs pinned packages from Docker’s signed apt repository. Docker itself may manage firewall rules when it starts. Innkeep does not edit the daemon configuration or firewall.
- Outbound HTTPS, DNS and TCP 7844 for cloudflared. No inbound tunnel port. Leave loopback port 29771 free. Innkeep publishes apps to loopback ports 10001 through 19999. If Docker reports a port conflict, resolve it before retrying the install.
- The user, home, network, units and installation directory must be unused. A second install refuses the existing connection, including a command from a different account.

## How it works

The installer checks the host before installing anything. It verifies Node 24.24.0, cloudflared 2026.12.2 and the embedded connector with SHA-256. The connector digest checks transfer integrity. The script itself is trusted through HTTPS, so review the script and site before running it as root.

The server generates a 32-byte bearer credential and a separate metrics token. It sends them with the code directly to the API over TLS. Only the connector credential’s SHA-256 hash remains on the server. Innkeep seals the credential with the existing AES-GCM and post-quantum keyrings, binding it to the account and machine. A separate hash authorizes confirmation retries. Metrics use the existing collector protocol.

Redemption reserves cleanup before creating a managed tunnel and proxied CNAME. The only returned secret is the tunnel’s own token, delivered to the installer and kept in a root-readable file. The account token stays in the private API. Two units start independently of Docker. The connector listens on 127.0.0.1, and cloudflared reaches it over HTTP/2. The API checks the server’s identity and hardware through the tunnel before listing the machine.

A failed installation rolls back local connector files and services on normal shell exit. A Durable Object alarm retries abandoned enrollment cleanup every five minutes after a ten-minute completion window. Redemption arms it before creating anything. The API resolves exact resource names again after lost responses. Keep the token permissions active. A power failure or SIGKILL can prevent shell cleanup. Inspect `systemctl status innkeep innkeep-tunnel` and the install directory before running the local uninstall command. Docker and downloaded images remain installed.

## Apps and removal

The same service driver runs Compose on either provider. Each server uses a random namespace for its projects and shared network. Only the web container joins that network. The connector checks the live Docker project and loopback binding before proxying a slot. The API checks publication in Postgres and authenticates even public requests. The connector removes the machine credential and restores the app’s Authorization header. Setup tickets, custom domains, logs and metrics use the existing workspace routes.

Agents, agent SSH, machine-wide apps such as Dokploy and Coolify, sleep controls, resizing and fork-based upgrades are unavailable. Inventory reports Offline when a fresh connector check fails. The server can still answer hardware checks when Docker is down.

Remove every app before selecting **Settings → Disconnect**. Type the machine name. Innkeep requests local uninstall and removes the tunnel, DNS record, metrics and stored connection. The server keeps running. If the machine was offline, or local cleanup failed, run this on the server after removing the apps.

```sh
sudo /opt/innkeep/uninstall
```

## Release checks

See the [Cloudflare setup](deploy.md#public-service-addresses). The namespace `ik<32 hex digits>.innkeep.tech` is reserved. The gateway refuses it without a well-formed key and otherwise passes the request to the tunnel, never to the API. Jobs need this because Durable Objects and Workflows run outside the zone, so their calls go through the `*/*` route. The connector checks the key itself. The private API calls the tunnel only through `tunnelFetch`. Keep `global_fetch_strictly_public` disabled. Cloudflare [documents direct origin routing for same-zone fetch](https://developers.cloudflare.com/workers/configuration/compatibility-flags/). Test both the request path and the job path against a managed tunnel before releasing. Check setup protection, application Authorization, streaming uploads, WebSockets, SSE timing, custom-domain TLS and offline disconnect. Quick tunnels do not establish these production properties.

Local Docker tests use disposable nested daemons, an API stand-in and loopback transport. They do not establish public reachability, provider firewall behavior, a real machine reboot or managed tunnel routing.

On 2026-12-28 the hosted service connected a temporary Ubuntu 24.04 server with an existing Docker 29.1.3 through the public command. Memos and Uptime Kuma installed through the managed tunnel. The setup gate, automatic publication, an application bearer token, WebSockets, an event stream, an 8 MB upload and its download, logs and live metrics worked. Apps listened on 127.0.0.1 only and returned after a reboot. Removing the apps and disconnecting left no connector files, containers, volumes, tunnel or DNS record. A clean server without Docker, a customer domain on this path and an offline disconnect were not checked live.
