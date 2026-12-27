# Coolify

[Coolify](https://github.com/coollabsio/coolify/tree/v4.7.13) deploys apps, databases and ready-made services from Git or Docker. It is Apache-2.0. Innkeep runs the unmodified official image.

## Its own machine

Coolify signs in to its machine as root over SSH, so it controls everything there. Innkeep installs it only on an empty machine, and then refuses other apps and agents there.

The `prepare` script starts a separate SSH server for this. It listens only on Docker's own address (172.17.0.1), accepts only the key made for this Coolify, and refuses passwords. Nothing outside the machine can reach it. Containers that Coolify deploys can reach the port, but they do not have the key.

Removing Coolify also deletes that SSH server, its key, and every app, database, volume and image Coolify created. Stopping Coolify closes all addresses but leaves deployed apps running on the machine.

## Addresses

The relay sends Coolify's own address to its dashboard, `/app` to its live updates and `/terminal/ws` to its terminal. Every other address goes to Coolify's Traefik.

- `blog--coolify-abc234.innkeep.tech` works for any name in front of the two dashes. Enter it as the domain of an app in Coolify.
- A custom domain is added in Innkeep first, then entered on the app in Coolify.
- HTTPS ends at Innkeep. A domain can start with `https://` or `http://` in Coolify. Its Let's Encrypt certificates are not used.
- Generated `sslip.io` addresses and published app ports are unreachable. Ready-made services start with such an address, so replace it with one of the forms above.
- `prepare` writes Traefik's settings before Coolify's first start, and Coolify keeps them. Resetting the proxy to Coolify's defaults drops the trusted headers and can break `https://` domains.

## Account and updates

Coolify creates the owner account from its environment with the Innkeep user's email, and never opens public sign-up. The probe checks that the owner exists, that sign-up is off and that `/register` refuses. Publication waits for all three.

Coolify's own update would replace its containers and lose their settings. Its update script is therefore replaced with one that refuses, and automatic updates are off. Innkeep will ship new versions. Usage reports to Coolify's makers are off.

## Checked on 2026-12-28

On a temporary 2 vCPU Boxd machine, through the Innkeep driver: install, owner sign-in, a refused second sign-up, two apps from an image with `https://` and `http://` domains, two Dockerfile builds from GitHub, PostgreSQL, the Uptime Kuma service, live updates and the terminal through Boxd's proxy, a proxy restart, two refused updates, stop, start, restart, address change, a machine reboot, removal and reinstallation. Containers used 496 MiB after a restart and 827 MiB after deployments. Nixpacks builds, Git provider sign-in, remote servers and backups were not proved.

`make templates` skips Coolify because it would change your own machine. Test it on a throwaway machine.
