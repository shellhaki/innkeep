# Add a service

1. Copy a folder in `templates/` and name it after the new kind. Start with Memos for one container or Umami for a private database. Put a small official icon in the same folder. Check the upstream licence.
2. In `compose.yaml`, keep `name: innkeep`. Name the web service after the folder and map its HTTP port once, for example `"3000:3000"`. Pin every release including helpers with an exact tag and the registry index digest. Check `docker buildx imagetools inspect IMAGE` for Linux AMD64 and your test platform. Use only project-owned named volumes. Leave networks to the driver.
3. Describe the app in `template.yaml`. Choose a category from [the validator](../apps/api/catalog.mts). Give the minimum machine size in MiB. Set `memory_mb` to null until measured. Health checks match one JSON property or the trimmed body with `text`. Use `${ORIGIN:?}` for the public origin. List secret variable names under `secrets` and require each with `${NAME:?}` in Compose. The machine creates 32 random bytes per secret once, in a mode 0600 slot file.
4. Keep setup private until an admin exists. For a JSON endpoint set `setup.path` and a dot-separated `setup.pending` field. Only an explicit false opens the gate. Kuma uses Socket.IO. For machine checks use `setup: machine` and export a fixed shell `probe` from `setup.ts`. Exit zero only on proof, without printing credentials. Supply an `admin.mts` test fixture that uses the app API, or an idempotent on-machine `initialize` script if the app ships with a default password.
5. Run `bun run apps/api/catalog.mts`, then `make templates APP=kind` on local Docker. Record the measured total, regenerate, and run `make check` and `make templates`. Commit generated files too. The Docker test uses random project names, loopback ports and a temporary shared network. It needs registry access. The fast check validates templates and generated files without Docker.

Only set `previous` for a tested upgrade from one pinned image with a single `data` volume. Multi-container upgrades are unavailable. Leave `legacy` off for new workspace services.

## Add an untested app

An app may join the catalog before anyone has tested it. Use `access: owner`, `setup: private` and `health: { answers: true }`, and leave `memory_mb` as null. The picker marks it Untested and only the owner can open it, so a first visitor can never claim its admin account.

- The driver puts a relay container in front of the app. It restores the public host and the app's own Authorization header, and removes the user's Boxd key before the request reaches the app.
- Use `${HOST:?}` where an app wants its address without https. List `NAME_32` or `NAME_B64` under `derived` when an app needs exactly 32 characters, or 32 bytes in base64, made from the secret `NAME`.
- Put a default sign-in, or a limit people must know about, in `note`.
- Run `make templates APP=kind` to start one app and check that it answers. `make templates APP=untested` does this for all of them and lists the ones that fail.

To promote an app, add a probe or a setup rule, change `access` to public, and pass the full lifecycle test.

`relay` can also be set on a tested app to send a path to a second container. Paths start with an underscore, such as `/_api: "api:8080"`. That prefix is removed. `paths` does the same for paths the app itself uses, and keeps them whole.

## Add an app that controls Docker

Set `whole_machine: true` and export `prepare` and `dispose` from `setup.ts`. `prepare` runs before every start and must be repeatable. `dispose` runs on removal and deletes everything the app created. Set `sites` to the container that serves the apps it hosts. See [Dokploy](dokploy.md) and [Coolify](coolify.md).

## Private addresses and setup

Services on one machine share a trust boundary. The driver connects just the web container to `innkeep` by service name. Existing services join on Start or Restart. Older names that are now reserved, such as db, use their unique slot name privately. Copy the private URL from Domains, for example `http://notes:5230`. Helpers stay on the project network. The collector measures the entire machine.

- [Gitea 28.5.0](https://github.com/go-gitea/gitea/tree/v28.5.0) uses SQLite and the web process only. Keep registration disabled and fill out the admin section of the installer. Publication requires an active administrator. See the [installer](https://github.com/go-gitea/gitea/blob/v28.5.0/routers/install/install.go) and [MIT licence](https://github.com/go-gitea/gitea/blob/v28.5.0/LICENSE).
- [Umami 3.5.1](https://github.com/umami-software/umami/blob/v3.5.1/docker-compose.yml) uses PostgreSQL 18.7. The machine calls the [password API](https://github.com/umami-software/umami/blob/v3.5.1/src/app/api/me/password/route.ts) and checks both the new login and rejection of the default. This keeps the app token local while Boxd uses the authorization header for setup. Use Show password in service Settings. Sign in as admin and change the initial password. Never paste the result into chat or logs. See the [MIT licence](https://github.com/umami-software/umami/blob/v3.5.1/LICENSE) and [PostgreSQL licence](https://www.postgresql.org/about/licence/).

## Setup and credentials

For a generated login, declare `admin: { username: admin, password: ADMIN_PASSWORD }` and include the key in `secrets`. The initializer must prove the password works. The authenticated dashboard reads only this key on demand, and hides it after a minute. Until publication, a waiting page keeps the proxy's Authorization header out of the app's login flow.

For an owner-only app, use `access: owner` and `setup: private`. A one-use ticket starts a 30-minute session. Open the app from Innkeep again to renew it. Only apps with a separate, verified account setup may be published or use custom domains.

A machine probe may export a fixed `finalize` script to close registration. It runs only after the initial account check and must be idempotent. The driver reconnects the web service and repeats the account check before allowing publication.

[Vaultwarden 1.38.0](https://github.com/dani-garcia/vaultwarden/blob/1.38.0/src/api/identity.rs) has no admin panel token. Register the vault through the owner gate. The probe checks for an enabled account with a password hash and keys in the private PostgreSQL database. It installs a persistent Compose override, reconciles the web container and requires both the disabled registration flag and a rejected registration request. Log in after the gate opens. No SMTP or invitations are configured.

[Open WebUI 0.14.3](https://github.com/open-webui/open-webui/blob/v0.14.3/backend/open_webui/main.py) provisions the first administrator during startup with signup disabled. The probe checks the authenticated role and effective signup setting. The slim image starts without a model provider. [Jellyfin](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/StartupController.cs) also requires a successful administrator login in addition to wizard completion. [Mealie](https://github.com/mealie-recipes/mealie/blob/v3.33.0/mealie/routes/users/crud.py) rotates its default password and checks that the old login fails.
