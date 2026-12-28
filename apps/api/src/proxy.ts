import { catalog, tunnelFetch, tunnelOrigin } from "@innkeep/drivers"
import { connect } from "@innkeep/db"
import { z } from "zod"
import type { Bindings } from "./index"
import { hostname, siteOwner } from "./domains"
import { machineKey } from "./machine"
import { digest } from "./metrics"
import { boxdOrigin as originSchema } from "./setup"

// Read by the relay in packages/drivers/src/slot.ts.
const appAuth = "X-Innkeep-Authorization"
const cookie = "__Host-ik-setup"
const noStore = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }
const missing = () => new Response("Not found", { status: 404, headers: noStore })
const pending = () => new Response("This service is being set up.", { status: 403, headers: noStore })
// Published routing is public, so an isolate may reuse it briefly instead of querying for every asset.
const routes = new Map<string, { origin: string; kuma: boolean; site: boolean; until: number }>()
const reuse = 15000

export function forward(
  request: Request,
  origin: string,
  key?: string,
  kuma = false,
  relayed = false,
  site = false,
  server?: { id: string; slot: number },
) {
  const url = new URL(request.url)
  const headers = new Headers(request.headers)
  // A hosted site decides for itself which pages may open its sockets.
  if (!site && headers.has("Upgrade") && headers.has("Origin")) {
    if (headers.get("Origin") !== url.origin) return Promise.resolve(new Response(null, { status: 403 }))
    // Boxd replaces the Host header, so the app must see a matching Origin. A connector keeps the public host.
    if (kuma && !server) headers.set("Origin", origin)
  }
  headers.delete("host")
  headers.delete("forwarded")
  headers.delete(appAuth)
  headers.delete("X-Innkeep-Port")
  headers.delete("X-Innkeep-Control")
  headers.set("X-Forwarded-Host", url.hostname)
  headers.set("X-Forwarded-Proto", "https")
  headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") ?? "")
  const cookies = headers
    .get("Cookie")
    ?.split(";")
    .filter((c) => !c.trim().startsWith(cookie + "="))
  if (cookies?.length) headers.set("Cookie", cookies.join(";"))
  else headers.delete("Cookie")
  if (key) {
    const own = headers.get("Authorization")
    if ((relayed || server) && own) headers.set(appAuth, own)
    headers.set("Authorization", "Bearer " + key)
  }
  if (server) {
    if (!key || origin !== tunnelOrigin(server.id)) return Promise.resolve(missing())
    if (headers.get("Upgrade")?.toLowerCase() === "websocket") headers.set("Connection", "Upgrade")
    else headers.delete("Connection")
    return tunnelFetch(
      server.id,
      key,
      url.pathname + url.search,
      { method: request.method, headers, body: request.body },
      server.slot,
    )
  }
  return fetch(originSchema.parse(origin) + url.pathname + url.search, {
    method: request.method,
    headers,
    body: request.body,
    redirect: "manual",
    cache: "no-store",
  })
}

export async function serve(request: Request, env: Bindings) {
  const url = new URL(request.url)
  if (!hostname.safeParse(url.hostname).success) return missing()
  if (url.protocol !== "https:")
    return Response.redirect("https://" + url.host + url.pathname + url.search, 308)
  const route = routes.get(url.hostname)
  if (route && route.until > Date.now() && url.pathname !== "/.innkeep/open")
    return forward(request, route.origin, undefined, route.kuma, false, route.site)
  routes.delete(url.hostname)
  const db = await connect(env.DB.connectionString)
  try {
    const owner = siteOwner(url.hostname)
    const h = await db.addresses.resolve(owner ?? url.hostname)
    if (
      !h ||
      !h.app.free ||
      !h.app.url ||
      (h.memory ? h.app.url !== tunnelOrigin(h.id) : !originSchema.safeParse(h.app.url).success) ||
      (owner && !catalog[h.app.kind].sites) ||
      (h.job?.action === "remove" && h.job.service === h.app.name)
    )
      return missing()
    const { user_id: user, app: s } = h
    const origin = h.app.url
    const server = h.memory ? { id: h.id, slot: s.slot } : undefined
    const exchange = url.pathname === "/.innkeep/open" && request.method === "POST"
    const privateApp = catalog[s.kind].access === "owner"
    if (!privateApp && s.published) {
      const site = !!catalog[s.kind].sites && url.hostname !== s.free
      if (exchange && !site) return missing()
      const kuma = catalog[s.kind].rewriteOrigin
      if (server) {
        const key = await machineKey(db, env, user, h)
        return key ? forward(request, origin, key, kuma, false, site, server) : missing()
      }
      if (routes.size >= 1000) routes.clear()
      if (!h.job) routes.set(url.hostname, { origin, kuma, site, until: Date.now() + reuse })
      return forward(request, origin, undefined, kuma, false, site)
    }
    if (url.hostname !== s.free) return pending()
    if (exchange) {
      if (
        request.headers.get("Origin") !== "https://innkeep.tech" ||
        Number(request.headers.get("Content-Length") ?? "0") > 256 ||
        request.headers.get("Content-Type") !== "application/x-www-form-urlencoded"
      )
        return pending()
      const ticket = z.uuid().safeParse(new URLSearchParams(await request.text()).get("ticket"))
      const session = crypto.randomUUID()
      if (
        !ticket.success ||
        !(await db.addresses.exchange(user, s.free, await digest(ticket.data), await digest(session)))
      )
        return pending()
      if (!privateApp)
        await env.HOSTS.create({
          id: crypto.randomUUID(),
          params: { user, id: h.id, revision: h.revision, watch: s.free },
        })
      return new Response(null, {
        status: 204,
        headers: {
          ...noStore,
          "Access-Control-Allow-Origin": "https://innkeep.tech",
          "Access-Control-Allow-Credentials": "true",
          "Set-Cookie": cookie + "=" + session + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800",
        },
      })
    }
    const session = request.headers
      .get("Cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1)
    if (!session || !(await db.addresses.valid(user, s.free, await digest(session))))
      return new Response("Open this app from Innkeep again. Access lasts 30 minutes.", {
        status: 403,
        headers: noStore,
      })
    // The machine has already created this account. Wait for publication so
    // the app's login never competes with Boxd for the Authorization header.
    if (!privateApp && catalog[s.kind].admin) {
      if (request.method !== "GET" || url.pathname !== "/" || request.headers.has("Upgrade")) return pending()
      return new Response(
        '<!doctype html><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="5"><title>Opening app</title><p>Innkeep is verifying the admin account. This page will refresh automatically.</p><p>If this takes more than a minute, check the service in Innkeep.</p>',
        { headers: { ...noStore, "Content-Type": "text/html; charset=utf-8" } },
      )
    }
    if (request.headers.has("Upgrade") && request.headers.get("Origin") !== url.origin) return pending()
    const key = await machineKey(db, env, user, h)
    if (!key) return pending()
    if (request.headers.has("Origin") && request.headers.get("Origin") !== url.origin) return pending()
    return forward(request, origin, key, catalog[s.kind].rewriteOrigin, privateApp, false, server)
  } finally {
    await db.close()
  }
}
