import { catalog, tunnelFetch, tunnelOrigin } from "@innkeep/drivers"
import type { App } from "@innkeep/db"
import { z } from "zod"

export const boxdOrigin = z.string().regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+boxd\.sh$/)

export async function configured(app: App, key: string, id?: string) {
  const origin = id ? tunnelOrigin(id) : boxdOrigin.parse(app.url)
  if (origin !== app.url) return false
  const send = (path: string, headers: Headers) =>
    id
      ? tunnelFetch(id, key, path, { headers }, app.slot)
      : fetch(origin + path, { headers, redirect: "manual", cache: "no-store" })
  const rule = catalog[app.kind].setup
  const headers = new Headers({ Authorization: "Bearer " + key })
  if (rule === "socket") {
    headers.set("Upgrade", "websocket")
    const response = await send("/socket.io/?EIO=4&transport=websocket", headers)
    const socket = response.webSocket
    if (!socket) return false
    return kumaSetup(socket)
  }
  return httpSetup(rule, origin, headers, send)
}

export async function httpSetup(
  rule: { path: string; pending: string } | string,
  origin: string,
  headers: Headers,
  send?: (path: string, headers: Headers) => Promise<Response>,
) {
  if (typeof rule === "string") return false
  const response = send
    ? await send(rule.path, headers)
    : await fetch(origin + rule.path, { headers, redirect: "manual", cache: "no-store" })
  if (!response.ok) return false
  let value: unknown = await response.json()
  for (const field of rule.pending.split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, field)) return false
    value = (value as Record<string, unknown>)[field]
  }
  return value === false
}

export function kumaSetup(socket: WebSocket) {
  // The database setup flag is unrelated. Ask Socket.IO after handlers are installed.
  return new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer)
      resolve(ok)
      socket.close()
    }
    const timer = setTimeout(() => done(false), 5000)
    socket.addEventListener("message", ({ data }) => {
      if (typeof data !== "string") return
      if (data.startsWith("0")) socket.send("40")
      if (data.startsWith('42["loginRequired"')) socket.send('421["needSetup"]')
      if (data.startsWith("431")) done(data === "431[false]")
    })
    socket.accept?.()
  })
}
