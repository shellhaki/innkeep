type Gateway = {
  API: Fetcher
  ASSETS: Fetcher
}

const routes = new Set([
  "GET /admin/stats",
  "POST /admin/login",
  "POST /admin/logout",
  "GET /inventory",
  "POST /code",
  "POST /connect",
  "POST /open",
  "POST /credentials",
  "POST /verify",
  "POST /logout",
  "GET /workspace",
  "POST /workspace",
  "PUT /boxd",
])
const deny = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } })

/** The docs are static pages from the same export. Nothing here reaches the API. */
async function docs(request: Request, env: Gateway) {
  const { protocol, pathname } = new URL(request.url)
  if (request.method !== "GET" && request.method !== "HEAD") return deny(405)
  if (protocol !== "https:") return Response.redirect("https://docs.innkeep.tech" + pathname, 308)
  if (/^\/docs(\/|$)/.test(pathname)) return Response.redirect("https://docs.innkeep.tech" + (pathname.slice(5) || "/"), 308)
  // Pages have plain names. Everything else is a shared file, such as a font or style sheet.
  const page = /^\/([a-z-]*)\/?$/.exec(pathname)
  const target = page ? "/docs" + (page[1] && "/" + page[1]) : pathname
  if (!page && !/^\/(_next\/static\/[\w./-]+|[\w-]+\.(svg|png|woff2|txt))$/.test(pathname)) return deny(404)
  const asset = await env.ASSETS.fetch("https://innkeep.tech" + target, { method: request.method })
  const headers = new Headers(asset.headers)
  headers.set("X-Frame-Options", "DENY")
  headers.set("X-Content-Type-Options", "nosniff")
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  return new Response(asset.body, { status: asset.status, headers })
}

export default {
  async fetch(request: Request, env: Gateway): Promise<Response> {
    const url = new URL(request.url)
    const { pathname, origin } = url
    if (url.hostname === "docs.innkeep.tech") return docs(request, env)
    if (/^ik[a-f0-9]{32}\.innkeep\.tech\.?$/.test(url.hostname)) {
      // Jobs run outside this zone, so their calls to a connected server arrive here. Pass them to its tunnel,
      // which checks the key. The API never sees this name.
      if (url.hostname.endsWith(".") || !/^Bearer [a-f0-9]{64}$/.test(request.headers.get("Authorization") ?? ""))
        return deny(404)
      return fetch(request, { redirect: "manual", cache: "no-store" })
    }
    if (url.hostname !== "innkeep.tech") {
      // The API trusts bare internal names, so only public DNS names may reach it from here.
      if (!/\.[a-z]{2,63}$/.test(url.hostname)) return deny(404)
      return env.API.fetch(request, { redirect: "manual" })
    }
    const method = request.method
    if (/^\/docs(\/|$)/.test(pathname)) return Response.redirect("https://docs.innkeep.tech" + (pathname.slice(5) || "/"), 308)
    if (method === "GET" && pathname === "/connect.sh") return env.API.fetch("https://internal/connect.sh")
    if (method === "POST" && ["/connect/redeem", "/connect/finish"].includes(pathname)) {
      if (
        request.headers.has("Cookie") ||
        request.headers.has("Origin") ||
        request.headers.get("Content-Type") !== "application/json"
      )
        return deny(403)
      return env.API.fetch("https://internal" + pathname, {
        method,
        headers: { "Content-Type": "application/json" },
        body: request.body,
      })
    }
    if (/^\/metrics\/[a-zA-Z0-9_-]{1,128}\/samples$/.test(pathname) && method === "POST") {
      return env.API.fetch("https://internal" + pathname, {
        method,
        headers: { Authorization: request.headers.get("Authorization") ?? "" },
        body: request.body,
      })
    }
    if (method === "HEAD" && !pathname.startsWith("/api/") && !pathname.startsWith("/metrics/")) {
      return env.ASSETS.fetch(origin + pathname, { method })
    }
    if (method !== "GET" || request.headers.has("Upgrade")) {
      if (request.headers.get("Origin") !== origin) return deny(403)
    }
    if (
      /^\/metrics\/[a-zA-Z0-9_-]{1,128}\/live$/.test(pathname) &&
      method === "GET" &&
      request.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      return env.API.fetch("https://internal" + pathname, {
        headers: {
          Upgrade: "websocket",
          "Sec-WebSocket-Protocol": request.headers.get("Sec-WebSocket-Protocol") ?? "",
        },
      })
    }
    if (!pathname.startsWith("/api/")) {
      if (method !== "GET") return deny(405)
      const target = /^\/(machines(\/.*)?|settings|activity|dashboard)$/.test(pathname)
        ? "/machines"
        : pathname
      const asset = await env.ASSETS.fetch(origin + target)
      if (!["/machines", "/admin"].includes(target) || !asset.ok) return asset
      return new Response((await asset.text()).replace('id="workspace"', 'id="workspace" data-live="true"'), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
          "X-Frame-Options": "DENY",
        },
      })
    }
    const path = pathname.slice(4)
    const ticket = method === "POST" && /^\/metrics\/[a-zA-Z0-9_-]{1,128}\/ticket$/.test(path)
    const logs =
      method === "GET" && /^\/logs\/[a-z0-9-]{2,32}\/[a-z0-9-]{2,32}\/(install|runtime)$/.test(path)
    const agentLog = method === "GET" && /^\/agent-logs\/[a-z0-9-]{2,32}\/[a-z0-9-]{2,32}$/.test(path)
    const terminal = /^\/terminal\/[a-z0-9-]{2,32}\/[a-z0-9-]{2,32}\/(start|shell|onboard)\/[1-6]$/.test(path)
    const upgrade = request.headers.get("Upgrade")?.toLowerCase() === "websocket"
    // The origin check above covers every POST and every upgrade.
    if (terminal && (method === "POST" || (method === "GET" && upgrade))) {
      const copied = upgrade
        ? ["Cookie", "Upgrade", "Sec-WebSocket-Protocol"]
        : ["Cookie", "X-Innkeep-Ticket"]
      return env.API.fetch("https://internal/browser" + path, {
        method,
        headers: copied.map((name): [string, string] => [name, request.headers.get(name) ?? ""]),
      })
    }
    if (!agentLog && !routes.has(method + " " + path) && !ticket && !logs) return deny(404)
    if (method !== "GET" && !ticket && request.headers.get("Content-Type") !== "application/json")
      return deny(415)
    const headers = new Headers({
      "Content-Type": "application/json",
      Cookie: request.headers.get("Cookie") ?? "",
      "X-Client-IP": request.headers.get("CF-Connecting-IP") ?? "unknown",
    })
    if (path === "/credentials") headers.set("Origin", origin)
    if (ticket) headers.set("X-Innkeep-Ticket", request.headers.get("X-Innkeep-Ticket") ?? "")
    return env.API.fetch("https://internal/browser" + path, {
      method,
      headers,
      body: ticket ? null : request.body,
    })
  },
}
