# Catalog trials

Memory is the combined container usage in MiB after restart on local Docker. It is an idle sample. Minimum is the selected machine tier in MiB. A dash means unverified or unmeasured. Versions for excluded apps identify the source release reviewed, where available. Links point to upstream source. Each included image is pinned in its Compose file.

| App | Status | Version | Licence | Measured | Minimum | Notes |
| --- | --- | --- | --- | ---: | ---: | --- |
| [Vaultwarden](https://github.com/dani-garcia/vaultwarden/tree/1.38.0) | Left out | 1.38.0 | AGPL-3.0 | — | — | The admin panel uses a deployment token that the owner cannot rotate in the app. |
| [PocketBase](https://github.com/pocketbase/pocketbase/tree/v0.40.6) | Left out | v0.40.6 | MIT | — | — | Upstream provides build instructions but no official container image. |
| [Beszel](https://github.com/henrygd/beszel/tree/v0.21.2) | Added | 0.21.2 | MIT | 15 | 4096 | Add agents separately. Email alerts require SMTP. |
| [ntfy](https://github.com/binwiederhier/ntfy/tree/v2.39.0) | Added | v2.39.0 | Apache-2.0 or GPL-2.0 | 21 | 4096 |  |
| [Gotify](https://github.com/gotify/server/tree/v3.2.0) | Added | 3.2.0 | MIT | 31 | 4096 |  |
| [Vikunja](https://github.com/go-vikunja/vikunja/tree/v2.9.1) | Left out | v2.9.1 | AGPL-3.0 | — | — | The CLI refuses to grant instance administrator privileges without the admin-panel entitlement. |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS/tree/1.31.1) | Left out | 1.31.1 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Actual Budget](https://github.com/actualbudget/actual/tree/v26.12.0) | Added | 26.12.0 | MIT | 241 | 4096 |  |
| [Navidrome](https://github.com/navidrome/navidrome/tree/v0.66.0) | Added | 0.66.0 | GPL-3.0 | 20 | 4096 |  |
| [Mealie](https://github.com/mealie-recipes/mealie/tree/v3.33.0) | Left out | v3.33.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Forgejo](https://github.com/forgejo/forgejo) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
| [NocoDB](https://github.com/nocodb/nocodb/tree/2026.12.0) | Left out | 2026.12.0 | Sustainable Use | — | — | The Sustainable Use terms restrict providing the service to others. |
| [Healthchecks](https://github.com/healthchecks/healthchecks/tree/v5.1) | Left out | v5.1 | BSD-3-Clause | — | — | The full local lifecycle test has not passed. |
| [GoatCounter](https://github.com/arp242/goatcounter/tree/v2.7.0) | Left out | v2.7.0 | Modified EUPL-1.2 | — | — | The initial site is tied to a virtual host and a safe change of primary address has not been verified. |
| [Pocket ID](https://github.com/pocket-id/pocket-id/tree/v3.4.0) | Left out | v3.4.0 | BSD-2-Clause | — | — | The passkey-only setup needs a WebAuthn ceremony that the Docker fixture does not exercise. |
| [TriliumNext](https://github.com/TriliumNext/Trilium/tree/v0.109.0) | Left out | v0.109.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [SilverBullet](https://github.com/silverbulletmd/silverbullet/tree/3.0.1) | Left out | 3.0.1 | MIT | — | — | The full local lifecycle test has not passed. |
| [File Browser](https://github.com/filebrowser/filebrowser/tree/v2.63.23) | Left out | v2.63.23 | Apache-2.0 | — | — | Quick setup prints the generated password to the container log unless given a precomputed hash. |
| [Copyparty](https://github.com/9001/copyparty/tree/v1.20.29) | Left out | v1.20.29 | MIT | — | — | The account configuration requires a separate password provisioning and rotation process. |
| [Jellyfin](https://github.com/jellyfin/jellyfin/tree/v12.4) | Left out | v12.4 | GPL-2.0 | — | — | The full local lifecycle test has not passed. |
| [Audiobookshelf](https://github.com/advplyr/audiobookshelf/tree/v3.0.1) | Left out | v3.0.1 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Kavita](https://github.com/Kareadita/Kavita/tree/v0.9.2) | Left out | v0.9.2 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Calibre-Web](https://github.com/janeczku/calibre-web/tree/0.6.28) | Left out | 0.6.28 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Pinchflat](https://github.com/kieraneglin/pinchflat/tree/v2025.9.26) | Left out | v2025.9.26 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Wallos](https://github.com/bellamy/wallos) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
| [WriteFreely](https://github.com/writefreely/writefreely/tree/v0.17.3) | Left out | v0.17.3 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Homarr](https://github.com/homarr-labs/homarr/tree/v2.17.1) | Left out | v2.17.1 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [HomeBox](https://github.com/sysadminsmedia/homebox/tree/v0.27.1) | Left out | v0.27.1 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Flowise](https://github.com/FlowiseAI/Flowise/tree/flowise@3.1.4) | Left out | flowise@3.1.4 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Open WebUI](https://github.com/open-webui/open-webui/tree/v0.14.3) | Left out | v0.14.3 | BSD-3-Clause | — | — | The full local lifecycle test has not passed. |
| [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm/tree/v1.21.0) | Left out | v1.21.0 | MIT | — | — | The full local lifecycle test has not passed. |
| [IT-Tools](https://github.com/CorentinTh/it-tools/tree/v2024.10.22-7ca5933) | Left out | v2024.10.22-7ca5933 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Stirling PDF](https://github.com/Stirling-Tools/Stirling-PDF/tree/v3.6.3) | Left out | v3.6.3 | MIT and proprietary | — | — | The full local lifecycle test has not passed. |
| [BentoPDF](https://github.com/alam00000/bentopdf/tree/v2.8.12) | Left out | v2.8.12 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [PrivateBin](https://github.com/PrivateBin/PrivateBin/tree/2.1.1) | Left out | 2.1.1 | zlib and others | — | — | The full local lifecycle test has not passed. |
| [Homepage](https://github.com/gethomepage/homepage/tree/v2.11.0) | Left out | v2.11.0 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Glance](https://github.com/glanceapp/glance/tree/v0.8.9) | Left out | v0.8.9 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Dashy](https://github.com/Lissy93/dashy/tree/4.10.0) | Left out | 4.10.0 | MIT | — | — | The full local lifecycle test has not passed. |
| [WhoDB](https://github.com/clidey/whodb/tree/0.145.0) | Left out | 0.145.0 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Glances](https://github.com/nicolargo/glances/tree/v5.0.1) | Left out | v5.0.1 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Linkwarden](https://github.com/linkwarden/linkwarden/tree/v2.18.0) | Left out | v2.18.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Karakeep](https://github.com/karakeep-app/karakeep/tree/v0.36.0) | Left out | v0.36.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Docmost](https://github.com/docmost/docmost/tree/v0.98.2) | Left out | v0.98.2 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [BookStack](https://github.com/BookStackApp/BookStack/tree/v26.12.1) | Left out | v26.12.1 | MIT | — | — | The full local lifecycle test has not passed. |
| [Planka](https://github.com/plankanban/planka/tree/v2.3.1) | Left out | v2.3.1 | — | — | — | The full local lifecycle test has not passed. |
| [Paperless-ngx](https://github.com/paperless-ngx/paperless-ngx/tree/v3.6.3) | Left out | v3.6.3 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Listmonk](https://github.com/knadh/listmonk/tree/v7.0.0-beta.3) | Left out | v7.0.0-beta.3 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Ghost](https://github.com/TryGhost/Ghost/tree/v6.85.2) | Left out | v6.85.2 | MIT | — | — | The full local lifecycle test has not passed. |
| [Activepieces](https://github.com/activepieces/activepieces/tree/0.95.0) | Left out | 0.95.0 | MIT | — | — | The full local lifecycle test has not passed. |
| [Windmill](https://github.com/windmill-labs/windmill/tree/v1.921.2) | Left out | v1.921.2 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Automatisch](https://github.com/automatisch/automatisch/tree/v0.15.0) | Left out | v0.15.0 | — | — | — | The full local lifecycle test has not passed. |
| [Huginn](https://github.com/huginn/huginn/tree/v2026.12.26) | Left out | v2026.12.26 | MIT | — | — | The full local lifecycle test has not passed. |
| [LibreChat](https://github.com/danny-avila/LibreChat) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
| [Hoppscotch](https://github.com/hoppscotch/hoppscotch/tree/2026.11.1) | Left out | 2026.11.1 | MIT | — | — | The full local lifecycle test has not passed. |
| [Plausible](https://github.com/plausible/analytics/tree/v3.2.2) | Left out | v3.2.2 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Rybbit](https://github.com/rybbit-io/rybbit/tree/v2.10.0) | Left out | v2.10.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Infisical](https://github.com/Infisical/infisical/tree/v0.167.31) | Left out | v0.167.31 | MIT | — | — | The full local lifecycle test has not passed. |
| [Authentik](https://github.com/goauthentik/authentik) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
| [Outline](https://github.com/outline/outline/tree/v1.14.1) | Left out | v1.14.1 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Seafile](https://github.com/haiwen/seafile/tree/v9.0.5) | Left out | v9.0.5 | GPL-2.0 | — | — | The full local lifecycle test has not passed. |
| [Zipline](https://github.com/diced/zipline/tree/v4.8.5) | Left out | v4.8.5 | MIT | — | — | The full local lifecycle test has not passed. |
| [PhotoPrism](https://github.com/photoprism/photoprism/tree/261223-0b3d1d45a) | Left out | 261223-0b3d1d45a | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [RomM](https://github.com/rommapp/romm/tree/5.5.2) | Left out | 5.5.2 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Twenty](https://github.com/twentyhq/twenty) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
| [Invoice Ninja](https://github.com/invoiceninja/invoiceninja/tree/v5.14.1) | Left out | v5.14.1 | — | — | — | The full local lifecycle test has not passed. |
| [Firefly III](https://github.com/firefly-iii/firefly-iii/tree/v6.7.24) | Left out | v6.7.24 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Kimai](https://github.com/kimai/kimai/tree/2.78.0) | Left out | 2.78.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Formbricks](https://github.com/formbricks/formbricks/tree/6.3.2) | Left out | 6.3.2 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Cal.com](https://github.com/calcom/cal.com/tree/v6.2.0) | Left out | v6.2.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Documenso](https://github.com/documenso/documenso/tree/v2.23.1) | Left out | v2.23.1 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Typebot](https://github.com/baptisteArno/typebot.io/tree/v3.21.2) | Left out | v3.21.2 | — | — | — | The full local lifecycle test has not passed. |
| [Mattermost](https://github.com/mattermost/mattermost/tree/v11.7.18) | Left out | v11.7.18 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Immich](https://github.com/immich-app/immich/tree/v4.0.1) | Left out | v4.0.1 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [AFFiNE](https://github.com/toeverything/AFFiNE/tree/v0.27.5) | Left out | v0.27.5 | MIT | — | — | The full local lifecycle test has not passed. |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy-Cloud/tree/0.9.64) | Left out | 0.9.64 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Dify](https://github.com/langgenius/dify/tree/1.21.1) | Left out | 1.21.1 | Apache-2.0 | — | — | The full local lifecycle test has not passed. |
| [Appwrite](https://github.com/appwrite/appwrite/tree/2.8.2) | Left out | 2.8.2 | BSD-3-Clause | — | — | The full local lifecycle test has not passed. |
| [Plane](https://github.com/makeplane/plane/tree/v1.5.3) | Left out | v1.5.3 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Chatwoot](https://github.com/chatwoot/chatwoot/tree/v4.21.0) | Left out | v4.21.0 | MIT | — | — | The full local lifecycle test has not passed. |
| [Postiz](https://github.com/gitroomhq/postiz-app/tree/v2.31.0) | Left out | v2.31.0 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Tube Archivist](https://github.com/tubearchivist/tubearchivist/tree/v0.6.1) | Left out | v0.6.1 | GPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [Mastodon](https://github.com/mastodon/mastodon/tree/v5.0.4) | Left out | v5.0.4 | AGPL-3.0 | — | — | The full local lifecycle test has not passed. |
| [OpenStatus](https://github.com/openstatusHQ/openstatus) | Left out | — | — | — | — | The full local lifecycle test has not passed. |
