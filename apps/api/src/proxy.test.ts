import { readdirSync, readFileSync } from "node:fs"
import { afterEach, expect, it, vi } from "vitest"
import { catalog } from "@innkeep/drivers"
import { connect } from "@innkeep/db"
import { custom, siteOwner } from "./domains"
import { forward, serve } from "./proxy"
import { digest } from "./metrics"
import { seal } from "./keys"
import type { Bindings } from "./index"

afterEach(() => vi.unstubAllGlobals())
it("only permits external DNS names", () => {
  for (const name of [
    "boxd.sh",
    "innkeep.tech",
    "a.innkeep.tech",
    "nested.a.boxd.sh",
    "127.0.0.1",
    "[::1]",
    "x..org",
    "a-.com",
    "a/b.com",
    "a.com\n",
    "a".repeat(64) + ".org",
  ])
    expect(custom.safeParse(name).success).toBe(false)
  expect(custom.safeParse("status.example.org").success).toBe(true)
  expect(siteOwner("my-blog--dokploy-abc234.innkeep.tech")).toBe("dokploy-abc234.innkeep.tech")
  for (const name of ["dokploy-abc234.innkeep.tech", "--dokploy-abc234.innkeep.tech", "a--b.example.org", "a--b.c.innkeep.tech"])
    expect(siteOwner(name)).toBeUndefined()
})
it("streams requests, preserves app credentials and checks upgrade origin before translating for Kuma", async () => {
  const upstream = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(null, { status: 302, headers: { Location: "/login" } }),
  )
  vi.stubGlobal("fetch", upstream)
  const origin = "https://app.boxd.sh"
  const url = "https://example.org/hook?a=1"
  const request = new Request(url, {
    method: "POST",
    body: "payload",
    headers: {
      Authorization: "Bearer app",
      "CF-Connecting-IP": "192.0.2.4",
      "X-Forwarded-For": "fake",
      Cookie: "__Host-ik-setup=secret; id=123",
    },
  })
  expect((await forward(request, origin)).status).toBe(302)
  const [target, init] = upstream.mock.calls[0]!
  expect(target).toBe(origin + "/hook?a=1")
  expect(init.body).toBe(request.body)
  expect(init.redirect).toBe("manual")
  expect(Object.fromEntries(new Headers(init.headers))).toMatchObject({
    "x-forwarded-host": "example.org",
    "x-forwarded-proto": "https",
    "x-forwarded-for": "192.0.2.4",
    authorization: "Bearer app",
    cookie: "id=123",
  })
  const socket = (Origin: string) =>
    forward(new Request(url, { headers: { Origin, Upgrade: "websocket" } }), origin, undefined, true)
  expect((await socket("https://evil.org")).status).toBe(403)
  await socket("https://example.org")
  expect(Object.fromEntries(new Headers(upstream.mock.calls[1]![1].headers))).toMatchObject({
    upgrade: "websocket",
    origin,
  })
  expect(() => forward(request, "https://app.boxd.sh@evil.org")).toThrow()
  // A connected server receives the public host, so its app must receive the public Origin too.
  const id = "b".repeat(32)
  const own = "https://ik" + id + ".innkeep.tech"
  await forward(
    new Request(url, { headers: { Origin: "https://example.org", Upgrade: "websocket" } }),
    own, "c".repeat(64), true, false, false, { id, slot: 1 },
  )
  expect(new Headers(upstream.mock.calls.at(-1)![1].headers).get("Origin")).toBe("https://example.org")
})
it("never uses a redirect mode that Workers refuse at run time", () => {
  for (const name of readdirSync("apps/api/src"))
    if (/(?<!\.test)\.ts$/.test(name))
      expect(readFileSync("apps/api/src/" + name, "utf8"), name).not.toMatch(/redirect: "error"/)
})
const url = process.env.INNKEEP_TEST_DATABASE_URL
it.skipIf(!url)(
  "indexes hosts uniquely, redeems once within 30 seconds, then serves the published app without a ticket",
  async () => {
    const db = await connect(url!)
    const user = crypto.randomUUID()
    const free = "notes-" + user + ".innkeep.tech"
    const keyring = JSON.stringify({ active: 1, keys: { 1: btoa("a".repeat(32)) } })
    const env = {
      DB: { connectionString: url },
      KEYRING: keyring,
      QUANTUM_KEYRING: keyring,
      HOSTS: { create: vi.fn() },
    } as unknown as Bindings
    const upstream = vi.fn(async (_url: string, _init: RequestInit) => new Response("ok"))
    vi.stubGlobal("fetch", upstream)
    const visit = (path = "", init?: RequestInit) => serve(new Request("https://" + free + path, init), env)
    const exchange = (ticket: string) =>
      visit("/.innkeep/open", {
        method: "POST",
        headers: { Origin: "https://innkeep.tech", "Content-Type": "application/x-www-form-urlencoded" },
        body: "ticket=" + ticket,
      })
    try {
      expect((await visit()).status).toBe(404)
      await db.save(user, await seal(env, user, "bxd_fake"))
      const hosts = db.hosts(user)
      const h = (await hosts.create({ name: "server", vcpu: 1, region: "Frankfurt" }))!
      h.job = null
      h.services = [
        {
          name: "notes",
          slot: 1,
          kind: "memos",
          url: "https://ikapp1.test.boxd.sh",
          changed: 0,
          phase: "Running",
          version: "1",
          free,
        },
      ]
      await hosts.write(h, h.revision)
      const other = crypto.randomUUID()
      await db.save(other, await seal(env, other, "bxd_other"))
      const peer = (await db.hosts(other).create({ name: "server", vcpu: 1, region: "Frankfurt" }))!
      peer.services = h.services
      await expect(db.hosts(other).write(peer, peer.revision)).rejects.toMatchObject({ code: "23505" })
      expect(await db.addresses.issue(other, free, "fake")).toBe(false)
      expect((await visit()).status).toBe(403)
      const expired = crypto.randomUUID()
      await db.addresses.issue(user, free, await digest(expired), new Date(Date.now() - 31000))
      expect((await exchange(expired)).status).toBe(403)
      const ticket = crypto.randomUUID()
      await db.addresses.issue(user, free, await digest(ticket))
      const result = await exchange(ticket)
      expect(result.status).toBe(204)
      expect(result.headers.get("Access-Control-Allow-Origin")).toBe("https://innkeep.tech")
      expect((await exchange(ticket)).status).toBe(403)
      const cookie = result.headers.get("Set-Cookie")!
      expect(cookie).toContain("Secure; HttpOnly")
      expect(cookie).not.toContain("Domain=")
      expect((await visit("/", { headers: { Cookie: cookie.split(";")[0]! } })).status).toBe(200)
      expect(new Headers(upstream.mock.calls[0]![1].headers).get("authorization")).toBe("Bearer bxd_fake")
      const headers = { Cookie: cookie.split(";")[0]!, Origin: "https://" + free, Upgrade: "websocket" }
      expect((await visit("/", { headers })).status).toBe(200)
      expect(new Headers(upstream.mock.calls.at(-1)![1].headers).get("Upgrade")).toBe("websocket")
      expect((await visit("/", { headers: { ...headers, Origin: "https://other.test" } })).status).toBe(403)
      expect(await (await visit("/", { headers: { ...headers, Cookie: "" } })).text()).toContain("from Innkeep again")
      const original = catalog.memos.access
      try {
        catalog.memos.access = "owner"
        const privateTicket = crypto.randomUUID()
        await db.addresses.issue(user, free, await digest(privateTicket))
        expect((await exchange(privateTicket)).status).toBe(204)
        expect(env.HOSTS.create).toHaveBeenCalledTimes(1)
        expect((await visit("/", { headers })).status).toBe(200)
        const own = { ...headers, Authorization: "Bearer app", "X-Innkeep-Authorization": "forged" }
        expect((await visit("/", { headers: own })).status).toBe(200)
        const sent = new Headers(upstream.mock.calls.at(-1)![1].headers)
        expect(sent.get("Authorization")).toBe("Bearer bxd_fake")
        expect(sent.get("X-Innkeep-Authorization")).toBe("Bearer app")
        expect((await visit("/", { headers: { ...headers, "X-Innkeep-Authorization": "forged" } })).status).toBe(200)
        expect(new Headers(upstream.mock.calls.at(-1)![1].headers).has("X-Innkeep-Authorization")).toBe(false)
        expect((await visit()).status).toBe(403)
      } finally {
        catalog.memos.access = original
      }
      h.services[0]!.kind = "umami"
      await hosts.write(h, h.revision)
      const waiting = await visit("/", { headers: { Cookie: headers.Cookie } })
      expect(await waiting.text()).toContain("verifying the admin account")
      expect((await visit("/api", { headers })).status).toBe(403)
      h.services[0]!.kind = "memos"
      h.services[0]!.published = true
      await hosts.write(h, h.revision)
      expect((await visit()).status).toBe(200)
      expect(new Headers(upstream.mock.calls.at(-1)![1].headers).has("authorization")).toBe(false)
      // Only an app that hosts sites answers on addresses below its own.
      const site = "https://blog--" + free + "/"
      const page = (init?: RequestInit) => serve(new Request(site, init), env)
      expect((await page()).status).toBe(404)
      h.services[0]!.kind = "dokploy"
      h.services[0]!.published = false
      await hosts.write(h, h.revision)
      upstream.mockClear()
      expect((await page({ headers: { Cookie: headers.Cookie } })).status).toBe(403)
      expect(upstream).not.toHaveBeenCalled()
      h.services[0]!.published = true
      await hosts.write(h, h.revision)
      expect((await page()).status).toBe(200)
      const seen = new Headers(upstream.mock.calls.at(-1)![1].headers)
      expect(seen.get("X-Forwarded-Host")).toBe("blog--" + free)
      expect(seen.has("authorization")).toBe(false)
      const socket = { headers: { Origin: "https://other.test", Upgrade: "websocket" } }
      expect((await page(socket)).status).toBe(200)
      const own = await serve(new Request("https://" + free, socket), { ...env })
      expect(own.status).toBe(403)
    } finally {
      await db.close()
    }
  },
)

it("fails closed on missing setup fields, redirects and incomplete accounts", async () => {
  const { configured } = await import("./setup")
  const app = {
    kind: "memos",
    name: "notes",
    slot: 1,
    phase: "Running",
    changed: 0,
    version: "1",
    url: "https://notes.boxd.sh",
  } as const
  for (const [json, expected] of [
    [{}, false],
    [{ needsSetup: true }, false],
    [{ needsSetup: false }, true],
  ] as const) {
    vi.stubGlobal("fetch", async () => Response.json(json))
    expect(await configured(app, "fake")).toBe(expected)
  }
  vi.stubGlobal("fetch", async () => Response.redirect("https://example.org"))
  expect(await configured(app, "fake")).toBe(false)
})
