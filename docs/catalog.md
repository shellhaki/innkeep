# Catalog trials

Memory is the combined container usage in MiB after restart on local Docker, or on a Boxd machine for Dokploy and Coolify. It is an idle sample. Minimum is the selected machine tier in MiB. A dash means unverified or unmeasured. Versions for excluded apps identify the source release reviewed, where available. Links point to upstream source. Each included image is pinned in its Compose file. Untested apps have never been started on Innkeep. Their Compose files follow the maker's install guide, and they stay private to the owner until someone tests them.

| App | Status | Version | Licence | Measured | Minimum | Notes |
| --- | --- | --- | --- | ---: | ---: | --- |
| [Vaultwarden](https://github.com/dani-garcia/vaultwarden/tree/1.38.0) | Added | 1.38.0 | AGPL-3.0 | 43 | 4096 | The first account is the owner. The admin panel, invitations and email are disabled. |
| [Envi](https://github.com/envilabs/envisecrets/tree/v1.20.0) | Added | 1.20.0 | MIT | 118 | 4096 | The machine creates the administrator before the page opens. The CLI uses the app address followed by /_api. |
| [Coolify](https://github.com/coollabsio/coolify/tree/v4.7.13) | Added | 4.7.13 | Apache-2.0 | 827 | 4096 | Needs a machine of its own. See [Coolify](coolify.md). |
| [Dokploy](https://github.com/Dokploy/dokploy/tree/v0.32.0) | Added | v0.32.0 | Apache-2.0 with proprietary parts | 266 | 4096 | Needs a machine of its own. See [Dokploy](dokploy.md). |
| [PocketBase](https://github.com/pocketbase/pocketbase/tree/v0.40.6) | Untested | 0.43.3 | MIT | — | 4096 | The dashboard is at /_/. |
| [Beszel](https://github.com/henrygd/beszel/tree/v0.21.2) | Added | 0.21.2 | MIT | 15 | 4096 | Add agents separately. Email alerts require SMTP. |
| [ntfy](https://github.com/binwiederhier/ntfy/tree/v2.39.0) | Added | v2.39.0 | Apache-2.0 or GPL-2.0 | 21 | 4096 |  |
| [Gotify](https://github.com/gotify/server/tree/v3.2.0) | Added | 3.2.0 | MIT | 31 | 4096 |  |
| [Vikunja](https://github.com/go-vikunja/vikunja/tree/v2.9.1) | Untested | 2.9.1 | AGPL-3.0 | — | 4096 |  |
| [FreshRSS](https://github.com/FreshRSS/FreshRSS/tree/1.31.1) | Added | 1.31.1 | AGPL-3.0 | 23 | 4096 | Email recovery requires SMTP. |
| [Actual Budget](https://github.com/actualbudget/actual/tree/v26.12.0) | Added | 26.12.0 | MIT | 241 | 4096 |  |
| [Navidrome](https://github.com/navidrome/navidrome/tree/v0.66.0) | Added | 0.66.0 | GPL-3.0 | 20 | 4096 | Music must be supplied through the music volume. |
| [Mealie](https://github.com/mealie-recipes/mealie/tree/v3.33.0) | Added | v3.33.0 | AGPL-3.0 | 247 | 4096 | Email recovery requires SMTP. |
| [Forgejo](https://codeberg.org/forgejo/forgejo/tree/v17.0.5) | Untested | 17.0.5 | GPL-3.0 | — | 4096 | Create the administrator in the setup page before you install. Git over SSH is off. |
| [NocoDB](https://github.com/nocodb/nocodb/tree/2026.12.0) | Untested | 2026.12.0 | Sustainable Use | — | 4096 |  |
| [Healthchecks](https://github.com/healthchecks/healthchecks/tree/v5.1) | Left out | v5.1 | BSD-3-Clause | — | — | The pinned image overrides createsuperuser and rejected the unattended account creation flags. |
| [GoatCounter](https://github.com/arp242/goatcounter/tree/v2.7.0) | Untested | 2.7.0 | Modified EUPL-1.2 | — | 4096 | Websites cannot send visits to it while it is private. |
| [Pocket ID](https://github.com/pocket-id/pocket-id/tree/v3.4.0) | Untested | v3.5.0 | BSD-2-Clause | — | 4096 | Open /setup first to create the administrator. Other apps cannot use it for sign-in while it is private. |
| [TriliumNext](https://github.com/TriliumNext/Trilium/tree/v0.109.0) | Untested | v0.109.0 | AGPL-3.0 | — | 4096 |  |
| [SilverBullet](https://github.com/silverbulletmd/silverbullet/tree/3.0.1) | Untested | 3.0.1 | MIT | — | 4096 |  |
| [File Browser](https://github.com/filebrowser/filebrowser/tree/v2.63.23) | Untested | v2.63.23 | Apache-2.0 | — | 4096 | Sign in as admin. The first password is in Logs. |
| [Copyparty](https://github.com/9001/copyparty/tree/v1.20.29) | Untested | 1.20.29 | MIT | — | 4096 |  |
| [Jellyfin](https://github.com/jellyfin/jellyfin/tree/v12.4) | Added | 12.4 | GPL-2.0 | 175 | 4096 | Supply media through the media volume. |
| [Audiobookshelf](https://github.com/advplyr/audiobookshelf/tree/v3.0.1) | Untested | 3.0.1 | GPL-3.0 | — | 4096 | Upload books in the app. Phone apps cannot connect while it is private. |
| [Kavita](https://github.com/Kareadita/Kavita/tree/v0.9.2) | Untested | 0.9.2 | GPL-3.0 | — | 4096 | It reads files from /books. Innkeep cannot upload files there yet. |
| [Calibre-Web](https://github.com/janeczku/calibre-web/tree/0.6.28) | Untested | 0.6.28 | GPL-3.0 | — | 4096 | First sign-in: admin with password admin123. Change it straight away. It needs a Calibre library in /books, and Innkeep cannot upload one yet. |
| [Pinchflat](https://github.com/kieraneglin/pinchflat/tree/v2025.9.26) | Untested | v2025.6.6 | AGPL-3.0 | — | 4096 | It has no login of its own. |
| [Wallos](https://github.com/bellamy/wallos) | Untested | 6.2.1 | — | — | 4096 |  |
| [WriteFreely](https://github.com/writefreely/writefreely/tree/v0.17.3) | Planned | v0.17.3 | AGPL-3.0 | — | — |  |
| [Homarr](https://github.com/homarr-labs/homarr/tree/v2.17.1) | Untested | v2.17.1 | Apache-2.0 | — | 4096 |  |
| [HomeBox](https://github.com/sysadminsmedia/homebox/tree/v0.27.1) | Untested | 0.27.1 | AGPL-3.0 | — | 4096 |  |
| [Flowise](https://github.com/FlowiseAI/Flowise/tree/flowise@3.1.4) | Untested | 3.1.4 | Apache-2.0 | — | 4096 | Add a model provider key inside the app. |
| [Open WebUI](https://github.com/open-webui/open-webui/tree/v0.14.3) | Added | v0.14.3-slim | Open WebUI License | 222 | 4096 | No model provider is needed for setup. Connect a model to chat. |
| [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm/tree/v1.21.0) | Untested | 1.21.0 | MIT | — | 4096 | Connect a model provider during setup. |
| [IT-Tools](https://github.com/CorentinTh/it-tools/tree/v2024.10.22-7ca5933) | Untested | 2024.10.22-7ca5933 | GPL-3.0 | — | 4096 |  |
| [Stirling PDF](https://github.com/Stirling-Tools/Stirling-PDF/tree/v3.6.3) | Untested | 3.6.3 | MIT and proprietary | — | 4096 |  |
| [BentoPDF](https://github.com/alam00000/bentopdf/tree/v2.8.12) | Untested | 2.8.12 | AGPL-3.0 | — | 4096 |  |
| [PrivateBin](https://github.com/PrivateBin/PrivateBin/tree/2.1.1) | Untested | 2.1.1 | zlib and others | — | 4096 | People cannot open your links while it is private. |
| [Homepage](https://github.com/gethomepage/homepage/tree/v2.11.0) | Planned | v2.11.0 | GPL-3.0 | — | — |  |
| [Glance](https://github.com/glanceapp/glance/tree/v0.8.9) | Planned | v0.8.9 | AGPL-3.0 | — | — |  |
| [Dashy](https://github.com/Lissy93/dashy/tree/4.10.0) | Untested | 4.10.10 | MIT | — | 4096 | It has no login of its own. |
| [WhoDB](https://github.com/clidey/whodb/tree/0.145.0) | Untested | 0.145.0 | Apache-2.0 | — | 4096 | Connect to a database on this machine by its private address. |
| [Glances](https://github.com/nicolargo/glances/tree/v5.0.1) | Planned | v5.0.1 | LGPL-3.0 | — | — |  |
| [Linkwarden](https://github.com/linkwarden/linkwarden/tree/v2.18.0) | Untested | v2.18.0 | AGPL-3.0 | — | 4096 |  |
| [Karakeep](https://github.com/karakeep-app/karakeep/tree/v0.36.0) | Untested | 0.36.0 | AGPL-3.0 | — | 4096 | Screenshots and AI tags are off. |
| [Docmost](https://github.com/docmost/docmost/tree/v0.98.2) | Untested | 0.98.2 | AGPL-3.0 | — | 4096 |  |
| [BookStack](https://github.com/BookStackApp/BookStack/tree/v26.12.1) | Untested | 26.12.1 | MIT | — | 4096 | First sign-in: admin@admin.com with password password. Change it straight away. |
| [Planka](https://github.com/plankanban/planka/tree/v2.3.1) | Untested | 2.3.1 | — | — | 4096 |  |
| [Paperless-ngx](https://github.com/paperless-ngx/paperless-ngx/tree/v3.6.3) | Untested | 3.6.3 | GPL-3.0 | — | 4096 |  |
| [Listmonk](https://github.com/knadh/listmonk/tree/v7.0.0-beta.3) | Untested | v6.2.0 | AGPL-3.0 | — | 4096 | Sending email needs your own SMTP server. |
| [Ghost](https://github.com/TryGhost/Ghost/tree/v6.85.2) | Untested | 6.85.1 | MIT | — | 4096 | Open /ghost to create your account. Visitors cannot read it while it is private. |
| [Activepieces](https://github.com/activepieces/activepieces/tree/0.95.0) | Untested | 0.95.0 | MIT | — | 4096 | Webhooks from other services cannot reach it while it is private. |
| [Windmill](https://github.com/windmill-labs/windmill/tree/v1.921.2) | Untested | 1.921.2 | Apache-2.0 | — | 4096 | First sign-in: admin@windmill.dev with password changeme. Change it straight away. |
| [Automatisch](https://github.com/automatisch/automatisch/tree/v0.15.0) | Planned | v0.15.0 | — | — | — |  |
| [Huginn](https://github.com/huginn/huginn/tree/v2026.12.26) | Planned | v2026.12.26 | MIT | — | — |  |
| [LibreChat](https://github.com/danny-avila/LibreChat) | Untested | v0.8.7 | — | — | 4096 | Register an account, then add your own provider keys in the chat screen. |
| [Hoppscotch](https://github.com/hoppscotch/hoppscotch/tree/2026.11.1) | Planned | 2026.11.1 | MIT | — | — |  |
| [Plausible](https://github.com/plausible/analytics/tree/v3.2.2) | Untested | v3.2.2 | AGPL-3.0 | — | 4096 | Websites cannot send visits to it while it is private. |
| [Rybbit](https://github.com/rybbit-io/rybbit/tree/v2.10.0) | Planned | v2.10.0 | AGPL-3.0 | — | — |  |
| [Infisical](https://github.com/Infisical/infisical/tree/v0.167.31) | Untested | v0.167.31 | MIT | — | 4096 |  |
| [Authentik](https://github.com/goauthentik/authentik) | Untested | 2026.11.1 | — | — | 4096 | Other apps cannot use it for sign-in while it is private. |
| [Outline](https://github.com/outline/outline/tree/v1.14.1) | Planned | v1.14.1 | Apache-2.0 | — | — |  |
| [Seafile](https://github.com/haiwen/seafile/tree/v9.0.5) | Planned | v9.0.5 | GPL-2.0 | — | — |  |
| [Zipline](https://github.com/diced/zipline/tree/v4.8.5) | Untested | 4.8.5 | MIT | — | 4096 | People cannot open your links while it is private. |
| [PhotoPrism](https://github.com/photoprism/photoprism/tree/261223-0b3d1d45a) | Untested | 261223 | AGPL-3.0 | — | 4096 |  |
| [RomM](https://github.com/rommapp/romm/tree/5.5.2) | Untested | 5.5.2 | AGPL-3.0 | — | 4096 |  |
| [Twenty](https://github.com/twentyhq/twenty) | Untested | v2.75.3 | — | — | 4096 |  |
| [Invoice Ninja](https://github.com/invoiceninja/invoiceninja/tree/v5.14.1) | Planned | v5.14.1 | — | — | — |  |
| [Firefly III](https://github.com/firefly-iii/firefly-iii/tree/v6.7.24) | Untested | 6.7.24 | AGPL-3.0 | — | 4096 |  |
| [Kimai](https://github.com/kimai/kimai/tree/2.78.0) | Untested | 2.78.0 | AGPL-3.0 | — | 4096 |  |
| [Formbricks](https://github.com/formbricks/formbricks/tree/6.3.2) | Planned | 6.3.2 | AGPL-3.0 | — | — |  |
| [Cal.com](https://github.com/calcom/cal.com/tree/v6.2.0) | Untested | v6.2.0 | AGPL-3.0 | — | 4096 | People cannot book with you while it is private. |
| [Documenso](https://github.com/documenso/documenso/tree/v2.23.1) | Planned | v2.23.1 | AGPL-3.0 | — | — |  |
| [Typebot](https://github.com/baptisteArno/typebot.io/tree/v3.21.2) | Planned | v3.21.2 | — | — | — |  |
| [Mattermost](https://github.com/mattermost/mattermost/tree/v11.7.18) | Untested | 12.2.1 | Apache-2.0 | — | 4096 | Your team cannot join while it is private. |
| [Immich](https://github.com/immich-app/immich/tree/v4.0.1) | Untested | v4.0.1 | AGPL-3.0 | — | 8192 | The phone app cannot connect while it is private. |
| [AFFiNE](https://github.com/toeverything/AFFiNE/tree/v0.27.5) | Untested | 0.27.5 | MIT | — | 4096 |  |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy-Cloud/tree/0.9.64) | Planned | 0.9.64 | AGPL-3.0 | — | — |  |
| [Dify](https://github.com/langgenius/dify/tree/1.21.1) | Planned | 1.21.1 | Apache-2.0 | — | — |  |
| [Appwrite](https://github.com/appwrite/appwrite/tree/2.8.2) | Planned | 2.8.2 | BSD-3-Clause | — | — |  |
| [Plane](https://github.com/makeplane/plane/tree/v1.5.3) | Planned | v1.5.3 | AGPL-3.0 | — | — |  |
| [Chatwoot](https://github.com/chatwoot/chatwoot/tree/v4.21.0) | Untested | v4.21.0 | MIT | — | 4096 | The website chat widget cannot reach it while it is private. |
| [Postiz](https://github.com/gitroomhq/postiz-app/tree/v2.31.0) | Planned | v2.31.0 | AGPL-3.0 | — | — |  |
| [Tube Archivist](https://github.com/tubearchivist/tubearchivist/tree/v0.6.1) | Planned | v0.6.1 | GPL-3.0 | — | — |  |
| [Mastodon](https://github.com/mastodon/mastodon/tree/v5.0.4) | Planned | v5.0.4 | AGPL-3.0 | — | — |  |
| [OpenStatus](https://github.com/openstatusHQ/openstatus) | Planned | — | — | — | — |  |
| [LobeChat](https://github.com/lobehub/lobe-chat) | Untested | 1.143.3 | — | — | 4096 | Add your own provider key in Settings. |
| [Node-RED](https://github.com/node-red/node-red) | Untested | 5.0.12 | — | — | 4096 | It has no login of its own. |
| [SearXNG](https://github.com/searxng/searxng) | Untested | 2026.12.26-351ea65e1 | — | — | 4096 |  |
| [LiteLLM](https://github.com/BerriAI/litellm) | Untested | v1.115.1 | — | — | 4096 | The dashboard is at /ui. |
| [Directus](https://github.com/directus/directus) | Untested | 12.8.0 | — | — | 4096 |  |
| [Baserow](https://github.com/baserow/baserow) | Untested | 3.0.2 | — | — | 4096 |  |
| [Adminer](https://github.com/vrana/adminer) | Untested | 6.3.4 | — | — | 4096 | Connect to a database on this machine by its private address. |
| [pgAdmin](https://github.com/pgadmin-org/pgadmin4) | Untested | 9.20.0 | — | — | 4096 |  |
| [phpMyAdmin](https://github.com/phpmyadmin/phpmyadmin) | Untested | 5.2.3 | — | — | 4096 | Connect to a database on this machine by its private address. |
| [code-server](https://github.com/coder/code-server) | Untested | 4.151.0 | — | — | 4096 |  |
| [Semaphore UI](https://github.com/semaphoreui/semaphore) | Untested | v2.20.26 | — | — | 4096 |  |
| [CloudBeaver](https://github.com/dbeaver/cloudbeaver) | Untested | 26.3.1 | — | — | 4096 |  |
| [draw.io](https://github.com/jgraph/docker-drawio) | Untested | 33.0.9 | — | — | 4096 | Save your files to your device. Nothing is stored on the machine. |
| [Grafana](https://github.com/grafana/grafana) | Untested | 13.4.1 | — | — | 4096 |  |
| [Metabase](https://github.com/metabase/metabase) | Untested | v0.66.3.4 | — | — | 4096 |  |
| [Matomo](https://github.com/matomo-org/matomo) | Untested | 6.0.1 | — | — | 4096 | Websites cannot send visits to it while it is private. |
| [changedetection.io](https://github.com/dgtlmoon/changedetection.io) | Untested | 0.71.5 | — | — | 4096 | Set a password in Settings. |
| [Keycloak](https://github.com/keycloak/keycloak) | Untested | 26.8.4 | — | — | 4096 | Other apps cannot use it for sign-in while it is private. |
| [Wiki.js](https://github.com/requarks/wiki) | Untested | 3.13.0 | — | — | 4096 |  |
| [HedgeDoc](https://github.com/hedgedoc/hedgedoc) | Untested | 1.12.3 | — | — | 4096 |  |
| [Etherpad](https://github.com/ether/etherpad-lite) | Untested | 3.4.0 | — | — | 4096 | The admin page is at /admin. |
| [Joplin Server](https://github.com/laurent22/joplin) | Untested | 3.8.1 | — | — | 4096 | First sign-in: admin@localhost with password admin. Change it straight away. Joplin apps cannot sync while it is private. |
| [Syncthing](https://github.com/syncthing/syncthing) | Untested | 2.2.0 | — | — | 4096 | Set a password in Settings. Devices connect through Syncthing relays, which can be slow. |
| [SFTPGo](https://github.com/drakkan/sftpgo) | Untested | v2.8.0 | — | — | 4096 | Use the web pages at /web/admin and /web/client. SFTP and FTP ports are not open. |
| [Nextcloud](https://github.com/nextcloud/server) | Untested | 35.0.4 | — | — | 4096 | Phone and desktop apps cannot sync while it is private. |
| [Komga](https://github.com/gotson/komga) | Untested | 1.30.3 | — | — | 4096 | It reads files from /data. Innkeep cannot upload files there yet. |
| [Snipe-IT](https://github.com/snipe/snipe-it) | Untested | v8.8.7 | — | — | 4096 |  |
| [Grocy](https://github.com/grocy/grocy) | Untested | 4.8.0 | — | — | 4096 | First sign-in: admin with password admin. Change it straight away. |
| [WordPress](https://github.com/WordPress/WordPress) | Untested | 7.2.0 | — | — | 4096 | Visitors cannot see the site while it is private. |
| [Miniflux](https://github.com/miniflux/v2) | Untested | 2.3.7 | — | — | 4096 |  |
| [wallabag](https://github.com/wallabag/wallabag) | Untested | 2.6.19 | — | — | 4096 | First sign-in: wallabag with password wallabag. Change it straight away. |
| [linkding](https://github.com/sissbruecker/linkding) | Untested | 1.47.0 | — | — | 4096 |  |
| [Tandoor Recipes](https://github.com/TandoorRecipes/recipes) | Untested | 2.7.12 | — | — | 4096 |  |
| [Monica](https://github.com/monicahq/monica) | Untested | 4.1.2 | — | — | 4096 |  |
| [Heimdall](https://github.com/linuxserver/Heimdall) | Untested | 2.8.9 | — | — | 4096 | It has no login until you set one. |
