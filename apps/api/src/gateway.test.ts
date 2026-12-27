import { expect, it, vi } from "vitest"
import gateway from "./gateway"
const forward = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }))
const env = { API: { fetch: forward } as unknown as Fetcher, ASSETS: {} as Fetcher }
const request = (path: string, origin = "https://app.test") =>
  gateway.fetch(
    new Request("https://app.test" + path, {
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
  const result = await gateway.fetch(new Request("https://app.test/machines/test/services"), {
    ...env,
    ASSETS: { fetch: assets } as unknown as Fetcher,
  })
  expect(assets).toHaveBeenCalledWith("https://app.test/machines")
  expect(await result.text()).toContain('data-live="true"')
  expect(result.headers.get("cache-control")).toContain("no-store")
})

it("limits unauthenticated forwarding to collector posts and origin-checked sockets", async () => {
  const post = new Request("https://app.test/metrics/host/samples", {
    method: "POST",
    headers: { Authorization: "Bearer test", Cookie: "fake" },
  })
  expect((await gateway.fetch(post, env)).status).toBe(204)
  const [url, init] = forward.mock.calls.at(-1)!
  expect(url).toBe("https://internal/metrics/host/samples")
  expect(new Headers(init.headers).has("Cookie")).toBe(false)
  const ws = new Request("https://app.test/metrics/host/live", {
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
