import { afterEach, expect, it, vi } from "vitest"
import { digest, Metrics } from "./metrics"

const token = "a".repeat(64)
const sample = { cpuPercent: 20, memoryBytes: 30, totalBytes: 90 }

function setup() {
  const storage = new Map<string, unknown>()
  const sockets = Array.from({ length: 2 }, () => ({ send: vi.fn(), close: vi.fn() }))
  const ctx = {
    storage: { deleteAll: async () => storage.clear(), kv: { get: storage.get.bind(storage), put: storage.set.bind(storage), delete: storage.delete.bind(storage) } },
    getWebSockets: () => sockets,
    acceptWebSocket: vi.fn(),
  } as unknown as DurableObjectState
  const request = (path: string, init: RequestInit) =>
    new Metrics(ctx).fetch(new Request("https://metrics/" + path, init))
  return {
    storage, sockets,
    reset: () => request("reset", { method: "DELETE" }),
    memory: async () => (await request("memory", { method: "GET" })).json(),
    ready: () => request("ready", { method: "GET" }),
    register: async () => request("collector", { method: "PUT", body: await digest(token) }),
    send: (data = sample) => request("samples", {
      method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify(data),
    }),
    ticket: () => request("ticket", { method: "POST", headers: { "X-Innkeep-Ticket": token } }),
    live: () => request("live", { headers: { Upgrade: "websocket", "Sec-WebSocket-Protocol": "innkeep.v1, " + token } }),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("rejects unregistered senders, validates samples and fans out the same stored value", async () => {
  const a = setup()
  const b = setup()
  await a.register()
  expect((await a.ready()).status).toBe(503)
  expect((await b.send()).status).toBe(401)
  expect((await a.send({ ...sample, memoryBytes: 100 })).status).toBe(400)
  expect((await a.send()).status).toBe(204)
  expect((await a.ready()).status).toBe(204)
  for (const socket of a.sockets) expect(socket.send).toHaveBeenCalledExactlyOnceWith(JSON.stringify((a.storage.get("history") as unknown[])[0]))
  expect(a.storage.get("collector")).toBe(await digest(token))
})

it("replays only the last five minutes when a viewer connects", async () => {
  vi.useFakeTimers()
  const server = { serializeAttachment: vi.fn(), send: vi.fn() }
  vi.stubGlobal("WebSocketPair", class {
    0 = {}
    1 = server
  })
  vi.stubGlobal("Response", class {
    status: number
    constructor(_: unknown, options: ResponseInit) { this.status = options.status ?? 200 }
  })
  const a = setup()
  await a.register()
  await a.send({ ...sample, cpuPercent: 99 })
  vi.advanceTimersByTime(3600000)
  expect((await a.ready()).status).toBe(503)
  for (let i = 0; i < 70; i++) {
    await a.send({ ...sample, cpuPercent: i })
    vi.advanceTimersByTime(5000)
  }
  await a.ticket()
  expect((await a.live()).status).toBe(101)
  const sent = server.send.mock.calls.map(([message]) => JSON.parse(message).cpuPercent)
  expect(sent).toEqual(Array.from({ length: 60 }, (_, i) => i + 10))
})

it("expires tickets after 30 seconds even when the object is recreated", async () => {
  vi.useFakeTimers()
  const a = setup()
  expect((await a.ticket()).status).toBe(204)
  vi.advanceTimersByTime(30000)
  expect((await a.live()).status).toBe(401)
})

it("admits only one concurrent upgrade per ticket", async () => {
  vi.stubGlobal("WebSocketPair", class {
    0 = {}
    1 = { serializeAttachment: vi.fn() }
  })
  vi.stubGlobal("Response", class {
    status: number
    constructor(_: unknown, options: ResponseInit) { this.status = options.status ?? 200 }
  })
  const a = setup()
  await a.ticket()
  const results = await Promise.all([a.live(), a.live()])
  expect(results.map(result => result.status).sort()).toEqual([101, 401])
})

it("revokes outstanding tickets, samples and collector access when a service is deleted", async () => {
  const service = setup()
  await service.register()
  await service.send()
  await service.ticket()
  expect((await service.reset()).status).toBe(204)
  expect(service.storage.size).toBe(0)
  for (const socket of service.sockets) expect(socket.close).toHaveBeenCalledOnce()
  expect((await service.send()).status).toBe(401)
  expect((await service.live()).status).toBe(401)
})

it("expires memory readings for downsizing after 30 seconds", async () => {
  vi.useFakeTimers()
  const a = setup()
  await a.register()
  await a.send()
  vi.advanceTimersByTime(29999)
  expect(await a.memory()).toMatchObject(sample)
  vi.advanceTimersByTime(1)
  expect(await a.memory()).toBeNull()
})
