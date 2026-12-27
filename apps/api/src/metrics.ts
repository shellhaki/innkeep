import { z } from "zod"

export const machineId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const credential = z.string().regex(/^[0-9a-f]{64}$/)
const sample = z.strictObject({
  cpuPercent: z.number().min(0).max(100),
  memoryBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().positive(),
}).refine(value => value.memoryBytes <= value.totalBytes)

export async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("")
}

// Five minutes of five-second samples, so charts open with their history.
const points = 60
const span = 330000

export class Metrics {
  private readonly ctx: DurableObjectState

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx
  }

  private history() {
    const since = Date.now() - span
    return (this.ctx.storage.kv.get<Array<{ at: number }>>("history") ?? []).filter((s) => s.at > since)
  }

  async fetch(request: Request) {
    const kv = this.ctx.storage.kv
    const path = new URL(request.url).pathname
    if (path === "/reset" && request.method === "DELETE") {
      for (const socket of this.ctx.getWebSockets()) socket.close(1000, "Service deleted")
      await this.ctx.storage.deleteAll()
      return new Response(null, { status: 204 })
    }
    if (path === "/collector" && request.method === "PUT") {
      const hash = credential.safeParse(await request.text())
      if (!hash.success) return new Response(null, { status: 400 })
      if (hash.data !== kv.get("collector")) kv.delete("history")
      kv.put("collector", hash.data)
      return new Response(null, { status: 204 })
    }
    if (path === "/memory" && request.method === "GET") {
      const latest = this.history().at(-1)
      return Response.json(latest && latest.at > Date.now() - 30000 ? latest : null)
    }
    if (path === "/ready" && request.method === "GET") {
      return new Response(null, { status: this.history().length ? 204 : 503 })
    }
    if (path === "/ticket" && request.method === "POST") {
      const token = credential.safeParse(request.headers.get("X-Innkeep-Ticket"))
      if (!token.success) return new Response(null, { status: 400 })
      const hash = await digest(token.data)
      const tickets = kv.get<Record<string, number>>("tickets") ?? {}
      const now = Date.now()
      for (const [key, expiry] of Object.entries(tickets)) {
        if (expiry <= now) delete tickets[key]
      }
      if (Object.keys(tickets).length >= 64) return new Response(null, { status: 429 })
      tickets[hash] = now + 30000
      kv.put("tickets", tickets)
      return new Response(null, { status: 204 })
    }
    if (path === "/samples" && request.method === "POST") {
      const token = credential.safeParse(request.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1])
      if (!token.success || await digest(token.data) !== kv.get("collector")) {
        return new Response(null, { status: 401 })
      }
      const input = sample.safeParse(await request.json().catch(() => null))
      if (!input.success) return new Response(null, { status: 400 })
      const point = { ...input.data, at: Date.now() }
      kv.put("history", [...this.history(), point].slice(-points))
      const message = JSON.stringify(point)
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send(message)
        } catch {
          socket.close(1011, "Delivery failed")
        }
      }
      return new Response(null, { status: 204 })
    }
    if (path !== "/live" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response(null, { status: 404 })
    }
    const protocols = request.headers.get("Sec-WebSocket-Protocol")?.split(/,\s*/)
    const token = credential.safeParse(protocols?.[1])
    if (protocols?.[0] !== "innkeep.v1" || !token.success) return new Response(null, { status: 401 })
    const hash = await digest(token.data)
    const tickets = kv.get<Record<string, number>>("tickets") ?? {}
    if ((tickets[hash] ?? 0) <= Date.now()) return new Response(null, { status: 401 })
    delete tickets[hash]
    kv.put("tickets", tickets)
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ connectedAt: Date.now() })
    for (const point of this.history()) server.send(JSON.stringify(point))
    return new Response(null, {
      status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": "innkeep.v1" },
    })
  }

  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "Read only")
  }
}
