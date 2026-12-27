import type { App } from "@innkeep/db"
import { z } from "zod"

export const boxdOrigin = z.string().regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+boxd\.sh$/)

export async function configured(app: App, key: string) {
  const origin = boxdOrigin.parse(app.url)
  const headers = new Headers({ Authorization: "Bearer " + key })
  if (app.kind === "uptime-kuma") {
    headers.set("Upgrade", "websocket")
    const response = await fetch(origin + "/socket.io/?EIO=4&transport=websocket", {
      headers,
      redirect: "manual",
    })
    const socket = response.webSocket
    if (!socket) return false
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
      socket.accept()
    })
  }
  const memos = app.kind === "memos"
  const response = await fetch(origin + (memos ? "/api/instance/profile" : "/rest/settings"), {
    headers,
    redirect: "manual",
    cache: "no-store",
  })
  if (!response.ok) return false
  const json = await response.json()
  return memos
    ? z.object({ needsSetup: z.literal(false) }).safeParse(json).success
    : z
        .object({ data: z.object({ userManagement: z.object({ showSetupOnFirstLoad: z.literal(false) }) }) })
        .safeParse(json).success
}
