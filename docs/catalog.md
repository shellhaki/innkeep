# Catalog trials

Memory is the combined container usage in MiB after restart on local Docker. It is an idle sample. Minimum is the selected machine tier in MiB. A dash means unverified or unmeasured. Versions for excluded apps identify the source release reviewed, where available. Links point to upstream source. Each included image is pinned in its Compose file.

| App | Status | Version | Licence | Measured | Minimum | Notes |
| --- | --- | --- | --- | ---: | ---: | --- |
| [Vaultwarden](https://github.com/dani-garcia/vaultwarden/tree/1.38.0) | Added | 1.38.0 | AGPL-3.0 | 43 | 4096 | The first account is the owner. The admin panel, invitations and email are disabled. |
| [PocketBase](https://github.com/pocketbase/pocketbase/tree/v0.40.6) | Planned | v0.40.6 | MIT | — | — |  |
| [Beszel](https://github.com/henrygd/beszel/tree/v0.21.2) | Added | 0.21.2 | MIT | 15 | 4096 | Add agents separately. Email alerts require SMTP. |
| [ntfy](https://github.com/binwiederhier/ntfy/tree/v2.39.0) | Added | v2.39.0 | Apache-2.0 or GPL-2.0 | 21 | 4096 |  |
| [Gotify](https://github.com/gotify/server/tree/v3.2.0) | Added | 3.2.0 | MIT | 31 | 4096 |  |
| [Vikunja](https://github.com/go-vikunja/vikunja/tree/v2.9.1) | Planned | v2.9.1 | AGPL-3.0 | — | — |  |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS/tree/1.31.1) | Added | 1.31.1 | AGPL-3.0 | 23 | 4096 | Email recovery requires SMTP. |
| [Actual Budget](https://github.com/actualbudget/actual/tree/v26.12.0) | Added | 26.12.0 | MIT | 241 | 4096 |  |
| [Navidrome](https://github.com/navidrome/navidrome/tree/v0.66.0) | Added | 0.66.0 | GPL-3.0 | 20 | 4096 | Music must be supplied through the music volume. |
| [Mealie](https://github.com/mealie-recipes/mealie/tree/v3.33.0) | Added | v3.33.0 | AGPL-3.0 | 247 | 4096 | Email recovery requires SMTP. |
| [Forgejo](https://codeberg.org/forgejo/forgejo/tree/v17.0.5) | Planned | v17.0.5 | GPL-3.0 | — | — |  |
| [NocoDB](https://github.com/nocodb/nocodb/tree/2026.12.0) | Planned | 2026.12.0 | Sustainable Use | — | — |  |
| [Healthchecks](https://github.com/healthchecks/healthchecks/tree/v5.1) | Left out | v5.1 | BSD-3-Clause | — | — | The pinned image overrides createsuperuser and rejected the unattended account creation flags. |
| [GoatCounter](https://github.com/arp242/goatcounter/tree/v2.7.0) | Planned | v2.7.0 | Modified EUPL-1.2 | — | — |  |
| [Pocket ID](https://github.com/pocket-id/pocket-id/tree/v3.4.0) | Planned | v3.4.0 | BSD-2-Clause | — | — |  |
| [TriliumNext](https://github.com/TriliumNext/Trilium/tree/v0.109.0) | Planned | v0.109.0 | AGPL-3.0 | — | — |  |
| [SilverBullet](https://github.com/silverbulletmd/silverbullet/tree/3.0.1) | Left out | 3.0.1 | MIT | — | — | Its image did not finish downloading within the original five-minute launch limit on the one allowed run. |
| [File Browser](https://github.com/filebrowser/filebrowser/tree/v2.63.23) | Planned | v2.63.23 | Apache-2.0 | — | — |  |
| [Copyparty](https://github.com/9001/copyparty/tree/v1.20.29) | Planned | v1.20.29 | MIT | — | — |  |
| [Jellyfin](https://github.com/jellyfin/jellyfin/tree/v12.4) | Added | 12.4 | GPL-2.0 | 175 | 4096 | Supply media through the media volume. |
| [Audiobookshelf](https://github.com/advplyr/audiobookshelf/tree/v3.0.1) | Planned | v3.0.1 | GPL-3.0 | — | — |  |
| [Kavita](https://github.com/Kareadita/Kavita/tree/v0.9.2) | Planned | v0.9.2 | GPL-3.0 | — | — |  |
| [Calibre-Web](https://github.com/janeczku/calibre-web/tree/0.6.28) | Planned | 0.6.28 | GPL-3.0 | — | — |  |
| [Pinchflat](https://github.com/kieraneglin/pinchflat/tree/v2025.9.26) | Planned | v2025.9.26 | AGPL-3.0 | — | — |  |
| [Wallos](https://github.com/bellamy/wallos) | Planned | — | — | — | — |  |
| [WriteFreely](https://github.com/writefreely/writefreely/tree/v0.17.3) | Planned | v0.17.3 | AGPL-3.0 | — | — |  |
| [Homarr](https://github.com/homarr-labs/homarr/tree/v2.17.1) | Planned | v2.17.1 | Apache-2.0 | — | — |  |
| [HomeBox](https://github.com/sysadminsmedia/homebox/tree/v0.27.1) | Planned | v0.27.1 | AGPL-3.0 | — | — |  |
| [Flowise](https://github.com/FlowiseAI/Flowise/tree/flowise@3.1.4) | Planned | flowise@3.1.4 | Apache-2.0 | — | — |  |
| [Open WebUI](https://github.com/open-webui/open-webui/tree/v0.14.3) | Added | v0.14.3-slim | Open WebUI License | 222 | 4096 | No model provider is needed for setup. Connect a model to chat. |
| [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm/tree/v1.21.0) | Planned | v1.21.0 | MIT | — | — |  |
| [IT-Tools](https://github.com/CorentinTh/it-tools/tree/v2024.10.22-7ca5933) | Planned | v2024.10.22-7ca5933 | GPL-3.0 | — | — |  |
| [Stirling PDF](https://github.com/Stirling-Tools/Stirling-PDF/tree/v3.6.3) | Planned | v3.6.3 | MIT and proprietary | — | — |  |
| [BentoPDF](https://github.com/alam00000/bentopdf/tree/v2.8.12) | Planned | v2.8.12 | AGPL-3.0 | — | — |  |
| [PrivateBin](https://github.com/PrivateBin/PrivateBin/tree/2.1.1) | Planned | 2.1.1 | zlib and others | — | — |  |
| [Homepage](https://github.com/gethomepage/homepage/tree/v2.11.0) | Planned | v2.11.0 | GPL-3.0 | — | — |  |
| [Glance](https://github.com/glanceapp/glance/tree/v0.8.9) | Planned | v0.8.9 | AGPL-3.0 | — | — |  |
| [Dashy](https://github.com/Lissy93/dashy/tree/4.10.0) | Planned | 4.10.0 | MIT | — | — |  |
| [WhoDB](https://github.com/clidey/whodb/tree/0.145.0) | Planned | 0.145.0 | Apache-2.0 | — | — |  |
| [Glances](https://github.com/nicolargo/glances/tree/v5.0.1) | Planned | v5.0.1 | LGPL-3.0 | — | — |  |
| [Linkwarden](https://github.com/linkwarden/linkwarden/tree/v2.18.0) | Planned | v2.18.0 | AGPL-3.0 | — | — |  |
| [Karakeep](https://github.com/karakeep-app/karakeep/tree/v0.36.0) | Planned | v0.36.0 | AGPL-3.0 | — | — |  |
| [Docmost](https://github.com/docmost/docmost/tree/v0.98.2) | Planned | v0.98.2 | AGPL-3.0 | — | — |  |
| [BookStack](https://github.com/BookStackApp/BookStack/tree/v26.12.1) | Planned | v26.12.1 | MIT | — | — |  |
| [Planka](https://github.com/plankanban/planka/tree/v2.3.1) | Planned | v2.3.1 | — | — | — |  |
| [Paperless-ngx](https://github.com/paperless-ngx/paperless-ngx/tree/v3.6.3) | Planned | v3.6.3 | GPL-3.0 | — | — |  |
| [Listmonk](https://github.com/knadh/listmonk/tree/v7.0.0-beta.3) | Planned | v7.0.0-beta.3 | AGPL-3.0 | — | — |  |
| [Ghost](https://github.com/TryGhost/Ghost/tree/v6.85.2) | Planned | v6.85.2 | MIT | — | — |  |
| [Activepieces](https://github.com/activepieces/activepieces/tree/0.95.0) | Planned | 0.95.0 | MIT | — | — |  |
| [Windmill](https://github.com/windmill-labs/windmill/tree/v1.921.2) | Planned | v1.921.2 | Apache-2.0 | — | — |  |
| [Automatisch](https://github.com/automatisch/automatisch/tree/v0.15.0) | Planned | v0.15.0 | — | — | — |  |
| [Huginn](https://github.com/huginn/huginn/tree/v2026.12.26) | Planned | v2026.12.26 | MIT | — | — |  |
| [LibreChat](https://github.com/danny-avila/LibreChat) | Planned | — | — | — | — |  |
| [Hoppscotch](https://github.com/hoppscotch/hoppscotch/tree/2026.11.1) | Planned | 2026.11.1 | MIT | — | — |  |
| [Plausible](https://github.com/plausible/analytics/tree/v3.2.2) | Planned | v3.2.2 | AGPL-3.0 | — | — |  |
| [Rybbit](https://github.com/rybbit-io/rybbit/tree/v2.10.0) | Planned | v2.10.0 | AGPL-3.0 | — | — |  |
| [Infisical](https://github.com/Infisical/infisical/tree/v0.167.31) | Planned | v0.167.31 | MIT | — | — |  |
| [Authentik](https://github.com/goauthentik/authentik) | Planned | — | — | — | — |  |
| [Outline](https://github.com/outline/outline/tree/v1.14.1) | Planned | v1.14.1 | Apache-2.0 | — | — |  |
| [Seafile](https://github.com/haiwen/seafile/tree/v9.0.5) | Planned | v9.0.5 | GPL-2.0 | — | — |  |
| [Zipline](https://github.com/diced/zipline/tree/v4.8.5) | Planned | v4.8.5 | MIT | — | — |  |
| [PhotoPrism](https://github.com/photoprism/photoprism/tree/261223-0b3d1d45a) | Planned | 261223-0b3d1d45a | AGPL-3.0 | — | — |  |
| [RomM](https://github.com/rommapp/romm/tree/5.5.2) | Planned | 5.5.2 | AGPL-3.0 | — | — |  |
| [Twenty](https://github.com/twentyhq/twenty) | Planned | — | — | — | — |  |
| [Invoice Ninja](https://github.com/invoiceninja/invoiceninja/tree/v5.14.1) | Planned | v5.14.1 | — | — | — |  |
| [Firefly III](https://github.com/firefly-iii/firefly-iii/tree/v6.7.24) | Planned | v6.7.24 | AGPL-3.0 | — | — |  |
| [Kimai](https://github.com/kimai/kimai/tree/2.78.0) | Planned | 2.78.0 | AGPL-3.0 | — | — |  |
| [Formbricks](https://github.com/formbricks/formbricks/tree/6.3.2) | Planned | 6.3.2 | AGPL-3.0 | — | — |  |
| [Cal.com](https://github.com/calcom/cal.com/tree/v6.2.0) | Planned | v6.2.0 | AGPL-3.0 | — | — |  |
| [Documenso](https://github.com/documenso/documenso/tree/v2.23.1) | Planned | v2.23.1 | AGPL-3.0 | — | — |  |
| [Typebot](https://github.com/baptisteArno/typebot.io/tree/v3.21.2) | Planned | v3.21.2 | — | — | — |  |
| [Mattermost](https://github.com/mattermost/mattermost/tree/v11.7.18) | Planned | v11.7.18 | Apache-2.0 | — | — |  |
| [Immich](https://github.com/immich-app/immich/tree/v4.0.1) | Planned | v4.0.1 | AGPL-3.0 | — | — |  |
| [AFFiNE](https://github.com/toeverything/AFFiNE/tree/v0.27.5) | Planned | v0.27.5 | MIT | — | — |  |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy-Cloud/tree/0.9.64) | Planned | 0.9.64 | AGPL-3.0 | — | — |  |
| [Dify](https://github.com/langgenius/dify/tree/1.21.1) | Planned | 1.21.1 | Apache-2.0 | — | — |  |
| [Appwrite](https://github.com/appwrite/appwrite/tree/2.8.2) | Planned | 2.8.2 | BSD-3-Clause | — | — |  |
| [Plane](https://github.com/makeplane/plane/tree/v1.5.3) | Planned | v1.5.3 | AGPL-3.0 | — | — |  |
| [Chatwoot](https://github.com/chatwoot/chatwoot/tree/v4.21.0) | Planned | v4.21.0 | MIT | — | — |  |
| [Postiz](https://github.com/gitroomhq/postiz-app/tree/v2.31.0) | Planned | v2.31.0 | AGPL-3.0 | — | — |  |
| [Tube Archivist](https://github.com/tubearchivist/tubearchivist/tree/v0.6.1) | Planned | v0.6.1 | GPL-3.0 | — | — |  |
| [Mastodon](https://github.com/mastodon/mastodon/tree/v5.0.4) | Planned | v5.0.4 | AGPL-3.0 | — | — |  |
| [OpenStatus](https://github.com/openstatusHQ/openstatus) | Planned | — | — | — | — |  |
