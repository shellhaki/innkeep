import { Hono, type Context } from "hono"
import { getCookie, setCookie } from "hono/cookie"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"
import { connect } from "@innkeep/db"
import type { Bindings } from "./index"
import { digest } from "./metrics"

type Env = { Bindings: Bindings }
const input = z.strictObject({ username: z.string().min(1).max(128), password: z.string().min(1).max(512) })
const cookie = "__Host-innkeep-admin"
const options = { secure: true, httpOnly: true, sameSite: "Strict", path: "/" } as const
// Every machine is one Durable Object call, and Workers Free allows little time per request.
const sampled = 100
const reading = z.object({ cpuPercent: z.number(), memoryBytes: z.number(), totalBytes: z.number() })

/** Comparing hashes under a fresh salt leaves nothing useful to measure in the time it takes. */
async function same(a: string, b: string) {
  const salt = crypto.randomUUID()
  return (await digest(salt + a)) === (await digest(salt + b))
}

function account(env: Bindings) {
  const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = env
  return username && password && password.length >= 16 ? { username, password } : undefined
}

/** The stored hash covers the password, so changing it ends every session. */
async function current(c: Context<Env>) {
  const owner = account(c.env)
  const token = getCookie(c, cookie)
  if (!owner || !token || !/^[0-9a-f]{64}$/.test(token)) return
  return digest(JSON.stringify([token, owner.username, owner.password]))
}

export const admin = new Hono<Env>()
admin.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store")
  return next()
})
admin.use("*", bodyLimit({ maxSize: 2048, onError: (c) => c.body(null, 413) }))

admin.post("/login", async (c) => {
  const owner = account(c.env)
  if (!owner) return c.body(null, 503)
  const parsed = input.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.body(null, 400)
  const ip = await digest(c.req.header("X-Client-IP") ?? "unknown")
  const db = await connect(c.env.DB.connectionString)
  try {
    if (!(await db.admin.attempt(ip))) return c.body(null, 429)
    const [name, word] = await Promise.all([
      same(parsed.data.username, owner.username),
      same(parsed.data.password, owner.password),
    ])
    if (!name || !word) return c.body(null, 401)
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("")
    await db.admin.start(await digest(JSON.stringify([token, owner.username, owner.password])), ip)
    setCookie(c, cookie, token, { ...options, maxAge: 12 * 3600 })
    return c.body(null, 204)
  } finally {
    await db.close()
  }
})

admin.post("/logout", async (c) => {
  const hash = await current(c)
  if (hash) {
    const db = await connect(c.env.DB.connectionString)
    await db.admin.end(hash).finally(db.close)
  }
  setCookie(c, cookie, "", { ...options, maxAge: 0 })
  return c.body(null, 204)
})

admin.get("/stats", async (c) => {
  const hash = await current(c)
  if (!hash) return c.body(null, 401)
  const db = await connect(c.env.DB.connectionString)
  const data = await (async () => {
    if (!(await db.admin.session(hash))) return
    return { overview: await db.admin.overview(), nodes: await db.admin.nodes(sampled) }
  })().finally(db.close)
  if (!data) return c.body(null, 401)
  // The last reading is already stored next to the API, so this never wakes a machine.
  const fleet = await Promise.all(
    data.nodes.map(async ({ remote, region, vcpu, memory }) => {
      const sample = await c.env.METRICS.getByName(remote)
        .fetch("https://metrics/memory")
        .then((r) => r.json())
        .then((value) => reading.safeParse(value).data)
        .catch(() => undefined)
      return {
        region,
        vcpu,
        own: memory !== null,
        ...(sample && { cpu: sample.cpuPercent, used: sample.memoryBytes, total: sample.totalBytes }),
      }
    }),
  )
  return c.json({ ...data.overview, fleet, at: Date.now() })
})
