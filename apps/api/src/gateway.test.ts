import { expect, it, vi } from "vitest"
import gateway from "./gateway"
const forward = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }))
const env = { API: { fetch: forward } as unknown as Fetcher, ASSETS: {} as Fetcher }
const request = (path: string, origin = "https://innkeep.tech") =>
  gateway.fetch(
    new Request("https://innkeep.tech" + path, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Client-IP": "spoof",
        Authorization: "Bearer foreign",
      },
    }),
    env,
  )
it("rejects cross-origin writes and arbitrary paths and strips forged credentials", async () => {
  expect((await request("/api/workspace", "https://other.test")).status).toBe(403)
  expect((await request("/api/users/" + crypto.randomUUID() + "/workspace")).status).toBe(404)
  expect((await request("/api/credentials", "https://other.test")).status).toBe(403)
  expect(forward).not.toHaveBeenCalled()
  expect((await request("/api/workspace")).status).toBe(204)
  const [url, init] = forward.mock.calls[0]!
  expect(url).toBe("https://internal/browser/workspace")
  expect(new Headers(init.headers).has("Authorization")).toBe(false)
  expect(new Headers(init.headers).get("X-Client-IP")).not.toBe("spoof")
})

it("serves the live shell on nested paths and leaves the public export separate", async () => {
  const shell = '<div id="workspace"></div>'
  const assets = vi.fn(async () => new Response(shell))
  const result = await gateway.fetch(new Request("https://innkeep.tech/machines/test/services/notes/domains"), {
    ...env,
    ASSETS: { fetch: assets } as unknown as Fetcher,
  })
  expect(assets).toHaveBeenCalledWith("https://innkeep.tech/machines")
  expect(await result.text()).toContain('data-live="true"')
  expect(result.headers.get("cache-control")).toContain("no-store")
})

it("limits unauthenticated forwarding to collector posts and origin-checked sockets", async () => {
  const post = new Request("https://innkeep.tech/metrics/host/samples", {
    method: "POST",
    headers: { Authorization: "Bearer test", Cookie: "fake" },
  })
  expect((await gateway.fetch(post, env)).status).toBe(204)
  const [url, init] = forward.mock.calls.at(-1)!
  expect(url).toBe("https://internal/metrics/host/samples")
  expect(new Headers(init.headers).has("Cookie")).toBe(false)
  const ws = new Request("https://innkeep.tech/metrics/host/live", {
    headers: { Origin: "https://other.test", Upgrade: "websocket" },
  })
  expect((await gateway.fetch(ws, env)).status).toBe(403)
})

it("keeps the apex on the public landing page", async () => {
  const assets = vi.fn(async () => new Response("Landing page"))
  const result = await gateway.fetch(new Request("https://innkeep.tech/"), {
    ...env,
    ASSETS: { fetch: assets } as unknown as Fetcher,
  })
  expect(assets).toHaveBeenCalledWith("https://innkeep.tech/")
  expect(await result.text()).toBe("Landing page")
})

it("sends the original service request through the binding, even on dashboard paths", async () => {
  const app = new Request("https://notes-random.innkeep.tech/api/workspace", {
    headers: { Authorization: "Bearer app" },
  })
  const binding = vi.fn(async () => new Response("service"))
  const result = await gateway.fetch(app, { ...env, API: { fetch: binding } as unknown as Fetcher })
  expect(await result.text()).toBe("service")
  expect(binding).toHaveBeenCalledWith(app, { redirect: "manual" })
})

it("forwards terminals only from the dashboard, with the cookie and nothing else", async () => {
  const path = "/api/terminal/server/codex/shell/1"
  const open = (origin: string, target = path) =>
    gateway.fetch(
      new Request("https://innkeep.tech" + target, {
        headers: {
          Origin: origin, Upgrade: "websocket", Cookie: "session", Authorization: "Bearer foreign",
          "Sec-WebSocket-Protocol": "innkeep.v1, token",
        },
      }),
      env,
    )
  forward.mockClear()
  expect((await open("https://other.test")).status).toBe(403)
  expect((await open("https://memos-abc234.innkeep.tech")).status).toBe(403)
  expect((await open("https://innkeep.tech", "/api/terminal/server/codex/root/1")).status).toBe(404)
  expect((await open("https://innkeep.tech", path + "/extra")).status).toBe(404)
  expect(forward).not.toHaveBeenCalled()
  await open("https://innkeep.tech")
  const headers = new Headers(forward.mock.calls[0]![1].headers)
  expect(headers.get("Cookie")).toBe("session")
  expect(headers.get("Sec-WebSocket-Protocol")).toBe("innkeep.v1, token")
  expect(headers.has("Authorization")).toBe(false)
  expect((await request(path, "https://other.test")).status).toBe(403)
  expect((await request(path)).status).toBe(204)
})

it("serves the docs host from static files and never reaches the API", async () => {
  forward.mockClear()
  const assets = vi.fn(async () => new Response("page"))
  const get = (url: string, method = "GET") =>
    gateway.fetch(new Request(url, { method, redirect: "manual" }), { ...env, ASSETS: { fetch: assets } as unknown as Fetcher })
  const page = await get("https://docs.innkeep.tech/security")
  expect(assets).toHaveBeenLastCalledWith("https://innkeep.tech/docs/security", { method: "GET" })
  expect(page.headers.get("X-Frame-Options")).toBe("DENY")
  await get("https://docs.innkeep.tech/")
  expect(assets).toHaveBeenLastCalledWith("https://innkeep.tech/docs", { method: "GET" })
  expect((await get("https://innkeep.tech/docs/boxd")).headers.get("Location")).toBe("https://docs.innkeep.tech/boxd")
  expect((await get("https://docs.innkeep.tech/api/workspace")).status).toBe(404)
  expect((await get("https://docs.innkeep.tech/security", "POST")).status).toBe(405)
  expect(forward).not.toHaveBeenCalled()
})

it("passes a connector host to its tunnel only with a key, and never to the API", async () => {
  forward.mockClear()
  const host = "ik" + "a".repeat(32) + ".innkeep.tech"
  for (const suffix of ["", "."]) {
    const res = await gateway.fetch(
      new Request("https://" + host + suffix + "/exec", { method: "POST" }),
      env,
    )
    expect(res.status).toBe(404)
  }
  const tunnel = vi.fn(async () => new Response("ok"))
  vi.stubGlobal("fetch", tunnel)
  const call = (name: string, key: string) =>
    gateway.fetch(new Request("https://" + name + "/exec", { method: "POST", headers: { Authorization: "Bearer " + key } }), env)
  expect((await call(host, "short")).status).toBe(404)
  expect((await call(host + ".", "b".repeat(64))).status).toBe(404)
  expect(tunnel).not.toHaveBeenCalled()
  expect((await call(host, "b".repeat(64))).status).toBe(200)
  expect(tunnel).toHaveBeenCalledWith(expect.objectContaining({ url: "https://" + host + "/exec" }), {
    redirect: "manual",
    cache: "no-store",
  })
  vi.unstubAllGlobals()
  expect(forward).not.toHaveBeenCalled()
  for (const path of ["/connect/redeem", "/connect/finish", "/api/connect"]) {
    expect((await request(path, "https://other.example")).status).toBe(403)
  }
})

it("serves the admin page uncached and forwards only its own routes", async () => {
  const assets = vi.fn(async () => new Response('<div id="admin"></div>'))
  const page = await gateway.fetch(new Request("https://innkeep.tech/admin"), {
    ...env,
    ASSETS: { fetch: assets } as unknown as Fetcher,
  })
  expect(assets).toHaveBeenCalledWith("https://innkeep.tech/admin")
  expect(page.headers.get("cache-control")).toContain("no-store")
  expect(page.headers.get("x-frame-options")).toBe("DENY")
  expect((await request("/api/admin/login", "https://other.test")).status).toBe(403)
  expect((await request("/api/admin/stats")).status).toBe(404)
  expect((await request("/api/admin/users")).status).toBe(404)
  expect((await request("/api/admin/login")).status).toBe(204)
  expect(forward.mock.calls.at(-1)![0]).toBe("https://internal/browser/admin/login")
})
