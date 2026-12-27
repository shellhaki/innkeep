# Dokploy

[Dokploy](https://github.com/Dokploy/dokploy/tree/v0.32.0) deploys apps and databases from Git, Docker images, Compose files or templates. Most of it is Apache-2.0. Files under its `proprietary` folders have a separate licence. Innkeep runs the unmodified official image.

## Its own machine

Dokploy uses the Docker socket, so it can read and delete anything on its machine. Innkeep installs it only on an empty machine, and then refuses other apps and agents there. Only a template with `whole_machine: true` may use the socket or host folders, and the catalog generator enforces this.

Removing Dokploy also deletes every app, database, volume and image it created. Innkeep's metrics collector stays. Stopping Dokploy closes all addresses but leaves deployed apps running on the machine.

## Swarm on Boxd

The `prepare` script starts a Swarm of one node that listens on loopback. Boxd's kernel has no IPVS, so a service's virtual address is unreachable. Dokploy's databases already use `dnsrr`. The first start makes `dnsrr` the default for new applications too. Two cases stay manual:

- A Compose app of type Stack needs `deploy: { endpoint_mode: dnsrr }` on each service that others call.
- Clearing an application's Swarm endpoint settings breaks its address. Set the mode back to `dnsrr`.

## Addresses

The relay sends Dokploy's own address to its dashboard and every other address to Traefik.

- `blog--dokploy-abc234.innkeep.tech` works for any name in front of the two dashes. Enter it as the domain of an app in Dokploy.
- A custom domain is added in Innkeep first, then entered on the app in Dokploy.
- HTTPS ends at Innkeep. Dokploy's HTTPS switch can be on or off. Its Let's Encrypt certificates are not used.
- Traefik and the dashboard publish no ports on the machine. Generated `sslip.io` addresses, preview addresses that need a wildcard domain, and published app ports are unreachable.

## Account and updates

The machine creates the owner account with the Innkeep user's email before the page opens. The probe checks that an owner exists and that Dokploy refuses another sign-up. Publication waits for both.

Dokploy's own Update button expects a Swarm service named dokploy and fails here. Innkeep will ship new versions.

## Checked on 2026-12-28

On a temporary 2 vCPU Boxd machine, through the Innkeep driver: install, owner sign-in, a refused second sign-up, an app from an image, a Dockerfile build from GitHub, PostgreSQL, a Compose app, HTTPS on and off, stop, start, restart, address change, Dokploy replacing Traefik, Docker cleanup, removal and reinstallation. A reboot was checked with the same containers started by hand. Idle memory was 266 MiB. Nixpacks builds, Git provider sign-in, remote servers and backups were not tried.

`make templates` skips Dokploy because it would change your own Docker. Test it on a throwaway machine.
