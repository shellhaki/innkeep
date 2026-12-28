import { connect, type EncryptedKey } from "@innkeep/db"
import { listMachines } from "@innkeep/drivers"
import { sign } from "hono/jwt"
import { beforeEach, expect, it, vi } from "vitest"
import app from "./index"

vi.mock("@innkeep/db", () => ({ connect: vi.fn() }))
vi.mock("@innkeep/drivers", async importOriginal => ({
  ...await importOriginal<typeof import("@innkeep/drivers")>(),
  listMachines: vi.fn(),
  serviceDriver: vi.fn(),
}))

const user = crypto.randomUUID()
const other = crypto.randomUUID()
const env = {
  DB: { connectionString: "unused" },
  KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("k".repeat(32)) } }),
  QUANTUM_KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("q".repeat(32)) } }),
  SERVICE_SECRET: "s".repeat(32),
}
const rows = new Map<string, EncryptedKey>()
const close = vi.fn(async () => {})

beforeEach(() => {
  vi.resetAllMocks()
  rows.clear()
  vi.mocked(connect).mockResolvedValue({
    admin: {
      attempt: vi.fn(),
      start: vi.fn(),
      session: vi.fn(),
      end: vi.fn(),
      nodes: vi.fn(),
      overview: vi.fn(),
    },
    connectors: {
      issue: vi.fn(),
      owner: vi.fn(),
      redeem: vi.fn(),
      finish: vi.fn(),
      expired: vi.fn(),
      unfinished: vi.fn(),
      forget: vi.fn(),
      pending: vi.fn(),
      key: vi.fn(),
    },
    addresses: { issue: vi.fn(), resolve: vi.fn(), valid: vi.fn(), exchange: vi.fn() },
    auth: {
      cancel: vi.fn(),
      issue: vi.fn(),
      verify: vi.fn(),
      session: vi.fn(),
      logout: vi.fn(),
      prune: vi.fn(),
    },
    link: vi.fn(),
    hosts: vi.fn(),
    services: vi.fn(),
    upgrades: vi.fn(),
    async save(id, key) {
      rows.set(id, key)
      return true
    },
    async read(id) {
      return rows.get(id)
    },
    stale: vi.fn(),
    rewrap: vi.fn(),
    close,
  })
  vi.mocked(listMachines).mockResolvedValue([])
})

async function request(method: string, id = user, sub = user, seconds = 30, apiKey = "bxd_fake") {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub, exp: Math.floor(Date.now() / 1000) + seconds,
  }, env.SERVICE_SECRET, "HS256")
  const route = method === "PUT" ? "boxd" : "machines"
  return app.request(`/users/${id}/${route}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(method === "PUT" ? { body: JSON.stringify({ apiKey }) } : {}),
  }, env)
}

it.each(["PUT", "GET"])("refuses another user's %s before contacting storage or Boxd", async method => {
  expect((await request(method, user, other)).status).toBe(403)
  expect((await request(method, user, user, -30)).status).toBe(401)
  expect((await request(method, user, user, 300)).status).toBe(401)
  expect(connect).not.toHaveBeenCalled()
  expect(listMachines).not.toHaveBeenCalled()
})

it("loads only the caller's encrypted key and never caches machine data", async () => {
  expect((await request("PUT")).status).toBe(204)
  expect(JSON.stringify(rows.get(user))).not.toContain("bxd_fake")
  expect((await request("GET", other, other)).status).toBe(404)
  const result = await request("GET")
  expect(result.headers.get("Cache-Control")).toContain("no-store")
  expect(await result.json()).toEqual({ machines: [] })
  expect(listMachines).toHaveBeenLastCalledWith("bxd_fake")
  expect(close).toHaveBeenCalledTimes(3)
})

it("keeps the previous key on validation failure and suppresses upstream errors", async () => {
  await request("PUT")
  const previous = rows.get(user)
  vi.mocked(listMachines).mockRejectedValueOnce(new Error("bxd_private"))
  const response = await request("PUT", user, user, 30, "bxd_private")
  expect(response.status).toBe(502)
  expect(await response.text()).not.toContain("bxd_private")
  expect(rows.get(user)).toBe(previous)
})

it("rejects malformed and oversized keys before contacting Boxd", async () => {
  expect((await request("PUT", user, user, 30, "invalid")).status).toBe(400)
  expect((await request("PUT", user, user, 30, "a".repeat(1200))).status).toBe(413)
  expect(listMachines).not.toHaveBeenCalled()
})

it.each(["GET", "POST"])("refuses cross-user service %s", async method => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: other, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const path = method === "POST" ? "n8n" : crypto.randomUUID()
  const result = await app.request(`/users/${user}/services/${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": crypto.randomUUID() },
  }, env)
  expect(result.status).toBe(403)
  expect(connect).not.toHaveBeenCalled()
})

it("rejects another user's metrics ticket before accessing the namespace", async () => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: other, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const response = await app.request(`/users/${user}/metrics/machine/ticket`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "X-Innkeep-Ticket": "a".repeat(64) },
  }, env)
  expect(response.status).toBe(403)
  expect(connect).not.toHaveBeenCalled()
})

it.each([["POST", ""], ["GET", "/job"], ["POST", "/job/confirm"]])("rejects another user's upgrade %s %s", async (method, suffix) => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: other, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const route = "/users/" + user + "/services/" + crypto.randomUUID() + "/upgrades" + suffix.replace("job", crypto.randomUUID())
  const result = await app.request(route, {
    method, headers: { Authorization: "Bearer " + token, "Idempotency-Key": crypto.randomUUID() },
  }, env)
  expect(result.status).toBe(403)
  expect(connect).not.toHaveBeenCalled()
})

it.each([
  ["GET", "catalog"],
  ["GET", "services"],
  ["POST", "services/memos"],
  ["POST", "services/uptime-kuma"],
  ["DELETE", "services/" + crypto.randomUUID()],
])("prevents cross-user access to %s %s", async (method, path) => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: other, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const result = await app.request("/users/" + user + "/" + path, {
    method, headers: { Authorization: "Bearer " + token, "Idempotency-Key": crypto.randomUUID() },
    ...(method === "DELETE" ? { body: JSON.stringify({ name: "ik-0123456789abcdef" }) } : {}),
  }, env)
  expect(result.status).toBe(403)
  expect(connect).not.toHaveBeenCalled()
})

it.each(["", "n8n", "ik-0123456789abcdef "])("requires an exact service name for deletion", async name => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: user, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const result = await app.request("/users/" + user + "/services/" + crypto.randomUUID(), {
    method: "DELETE", headers: { Authorization: "Bearer " + token }, body: JSON.stringify({ name }),
  }, env)
  expect(result.status).toBe(400)
  expect(connect).not.toHaveBeenCalled()
})

it("returns the three pinned templates without machine access", async () => {
  const token = await sign({
    iss: "innkeep-web", aud: "innkeep-api", sub: user, exp: Math.floor(Date.now() / 1000) + 30,
  }, env.SERVICE_SECRET, "HS256")
  const result = await app.request("/users/" + user + "/catalog", {
    headers: { Authorization: "Bearer " + token },
  }, env)
  expect(await result.json()).toEqual({ templates: [
    { name: "memos", keepAwake: false, version: "26.11.3" },
    { name: "n8n", keepAwake: true, version: "2.50.20" },
    { name: "uptime-kuma", keepAwake: true, version: "2.5.13" },
  ] })
  expect(connect).not.toHaveBeenCalled()
  expect(listMachines).not.toHaveBeenCalled()
})
