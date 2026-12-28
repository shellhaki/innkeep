import { expect, it, vi } from "vitest"
import { connect } from "@innkeep/db"
import api from "./index"

const url = process.env.INNKEEP_TEST_DATABASE_URL
const password = "a-long-test-password"
const sample = { cpuPercent: 50, memoryBytes: 1024, totalBytes: 4096, at: 1 }
const metrics = vi.fn(async () => Response.json(sample))
const env = {
  DB: { connectionString: url! },
  SERVICE_SECRET: "s".repeat(32),
  ADMIN_USERNAME: "keeper",
  ADMIN_PASSWORD: password,
  METRICS: { getByName: vi.fn(() => ({ fetch: metrics })) },
}
const request = (path: string, options: { cookie?: string; body?: object; ip?: string } = {}, bindings: object = env) =>
  api.request(
    "/browser/admin/" + path,
    {
      method: path === "stats" ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: options.cookie ?? "",
        "X-Client-IP": options.ip ?? crypto.randomUUID(),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    },
    bindings,
  )
async function signIn() {
  const result = await request("login", { body: { username: "keeper", password } })
  expect(result.status).toBe(204)
  const header = result.headers.get("Set-Cookie")!
  expect(header).toMatch(/^__Host-innkeep-admin=[0-9a-f]{64};/)
  for (const flag of ["HttpOnly", "Secure", "SameSite=Strict"]) expect(header).toContain(flag)
  return header.split(";")[0]!
}

it.skipIf(!url)("refuses everyone but the administrator and ends sessions", async () => {
  // A signed-in user is not an administrator, under either cookie name.
  const db = await connect(url!)
  const email = crypto.randomUUID() + "@example.test"
  const token = "ab".repeat(16) + crypto.randomUUID().replaceAll("-", "")
  const { digest } = await import("./metrics")
  await db.auth.issue(email, "proof", crypto.randomUUID())
  expect(await db.auth.verify(email, "proof", await digest(token))).toBe(true)
  await db.close()
  expect((await request("stats")).status).toBe(401)
  expect((await request("stats", { cookie: "__Host-innkeep=" + token })).status).toBe(401)
  expect((await request("stats", { cookie: "__Host-innkeep-admin=" + token })).status).toBe(401)

  expect((await request("login", { body: { username: "keeper", password: "wrong" } })).status).toBe(401)
  expect((await request("login", { body: { username: "other", password } })).status).toBe(401)
  expect((await request("login", { body: { username: "keeper", password, extra: 1 } })).status).toBe(400)

  const cookie = await signIn()
  expect((await request("stats", { cookie })).status).toBe(200)
  // The administrator is not a user either.
  expect((await api.request("/browser/workspace", { headers: { Cookie: cookie } }, env)).status).toBe(401)
  expect((await request("stats", { cookie }, { ...env, ADMIN_PASSWORD: password + "-changed" })).status).toBe(401)
  expect((await request("logout", { cookie })).status).toBe(204)
  expect((await request("stats", { cookie })).status).toBe(401)
})

it.skipIf(!url)("stays closed without a strong password and limits guesses", async () => {
  const body = { username: "keeper", password: "short" }
  expect((await request("login", { body }, { ...env, ADMIN_PASSWORD: undefined })).status).toBe(503)
  expect((await request("login", { body }, { ...env, ADMIN_PASSWORD: "short" })).status).toBe(503)
  const ip = crypto.randomUUID()
  for (let i = 0; i < 10; i++) expect((await request("login", { ip, body })).status).toBe(401)
  expect((await request("login", { ip, body: { username: "keeper", password } })).status).toBe(429)
  expect((await request("login", { body: { username: "keeper", password } })).status).toBe(204)
})
