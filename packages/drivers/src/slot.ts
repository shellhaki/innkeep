import { catalog, type ServiceKind } from "./catalog"

const relayImage =
  "caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0"

// Boxd replaces the Host header, so the relay restores the public one.
// An owner-only app is reached with the user's Boxd key in Authorization. The relay removes that key and
// puts back the header the app's own page sent.
const ownHeader = `          @app header X-Innkeep-Authorization *
          @plain not header X-Innkeep-Authorization *
          request_header @app Authorization {http.request.header.X-Innkeep-Authorization}
          request_header @plain -Authorization
`
function forward(to: string) {
  return `reverse_proxy ${to} {
              header_up Host {env.HOST}
              header_up X-Forwarded-Host {env.HOST}
              header_up X-Forwarded-Proto https
              header_up X-Forwarded-For {http.request.header.X-Forwarded-For}
            }`
}

// Boxd always adds this header, so only the machine's own health check arrives without it.
function siteRoute(to: string) {
  const host = "{http.request.header.X-Forwarded-Host}"
  return `        @site {
          header X-Forwarded-Host *
          not header X-Forwarded-Host {env.HOST}
        }
        handle @site {
          ${forward(to).replaceAll("{env.HOST}", host)}
        }
`
}

function relayed(kind: ServiceKind, inside: number, port: number, compose: string) {
  const ports = `    ports:\n      - "${inside}:${inside}"\n`
  const { sites, paths } = catalog[kind]
  const owner = catalog[kind].access === "owner"
  if (!compose.includes(ports)) throw new Error("Unexpected service template")
  return (
    compose.replace(ports, "").replace(
      "\nservices:\n",
      `
services:
  relay:
    image: ${relayImage}
    restart: unless-stopped
    ports:
      - "${port}:8080"
    environment:
      HOST: "\${HOST:?}"
    configs:
      - source: relay
        target: /etc/caddy/Caddyfile
`,
    ) +
    `configs:
  relay:
    content: |
      {
        admin off
        auto_https off
      }
      :8080 {
${sites ? siteRoute(sites) : ""}        route {
${owner ? ownHeader : ""}          request_header -X-Innkeep-Authorization
${Object.entries(catalog[kind].relay ?? {})
  .map(
    ([path, to]) => `          handle_path ${path}/* {
            ${forward(to)}
          }
`,
  )
  .join("")}${Object.entries(paths)
      .map(
        ([path, to]) => `          handle ${path}* {
            ${forward(to)}
          }
`,
      )
      .join("")}          handle {
            ${forward(kind + ":" + inside)}
          }
        }
      }
`
  )
}

export function slotInfo(slot: number, home = "/home/boxd") {
  if (!Number.isSafeInteger(slot) || slot < 1 || slot > 9999) throw new Error("Invalid service slot")
  const project = "ikapp" + slot
  return { project, dir: home + "/innkeep/" + project, port: 10000 + slot }
}

export function scopedCompose(kind: ServiceKind, slot: number, compose: string, namespace?: string) {
  const { project, port } = slotInfo(slot)
  const inside = catalog[kind].port
  const mapping = '"' + inside + ":" + inside + '"'
  if (!compose.startsWith("name: innkeep\n") || !compose.includes(mapping))
    throw new Error("Unexpected service template")
  const named = compose.replace("name: innkeep", "name: " + project)
  const result = catalog[kind].relay
    ? relayed(kind, inside, port, named)
    : named.replace(mapping, '"' + port + ":" + inside + '"')
  if (!namespace) return result
  if (!/^ik[a-f0-9]{32}$/.test(namespace) || catalog[kind].wholeMachine) throw Error("Unsupported app")
  // Fail closed if a future template adds another publication or long syntax.
  const ports = result.match(/^ +ports:.*$/gm)
  const mapped = `    ports:\n      - "${port}:`
  if (ports?.length !== 1 || !result.includes(mapped) || /^      - "\d+:\d+"\n      -/m.test(result))
    throw Error("Unexpected ports")
  return result
    .replace(ownHeader, "")
    .replace("name: " + project, "name: " + namespace + "-" + project)
    .replace(mapped, `    ports:\n      - "127.0.0.1:${port}:`)
}
