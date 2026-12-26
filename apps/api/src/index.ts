import { connect } from "@innkeep/db"
import { listMachines } from "@innkeep/drivers"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { verify } from "hono/jwt"
import { z } from "zod"
import { openKey, seal } from "./keys"

type Bindings = {
  DB: { connectionString: string }
  KEYRING: string
  SERVICE_SECRET: string
}

const identity = z.object({ sub: z.uuid(), exp: z.number().int() })
const credentials = z.strictObject({ apiKey: z.string().regex(/^bxd_[A-Za-z0-9_-]+$/).max(512) })
const app = new Hono<{ Bindings: Bindings; Variables: { userId: string } }>()

app.onError((_, c) => c.json({ error: "request_failed" }, 500))

app.use("/users/:id/*", async (c, next) => {
  c.header("Cache-Control", "private, no-store")
  const token = c.req.header("Authorization")?.match(/^Bearer (\S+)$/)?.[1]
  const secret = c.env.SERVICE_SECRET
  if (!token || !secret || secret.length < 32) return c.body(null, 401)
  const claims = await verify(token, secret, {
    alg: "HS256", iss: "innkeep-web", aud: "innkeep-api",
  }).catch(() => null)
  const parsed = identity.safeParse(claims)
  if (!parsed.success || parsed.data.exp > Math.floor(Date.now() / 1000) + 60) return c.body(null, 401)
  const userId = parsed.data.sub.toLowerCase()
  if (c.req.param("id") !== userId) return c.body(null, 403)
  c.set("userId", userId)
  return next()
})

app.put("/users/:id/boxd", bodyLimit({ maxSize: 1024, onError: c => c.body(null, 413) }), async c => {
  const input = credentials.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: "invalid_input" }, 400)
  const userId = c.get("userId")
  const key = await seal(c.env.KEYRING, userId, input.data.apiKey)
  try {
    await listMachines(input.data.apiKey)
  } catch {
    return c.json({ error: "boxd_unavailable" }, 502)
  }
  const db = await connect(c.env.DB.connectionString)
  try {
    await db.save(userId, key)
    return c.body(null, 204)
  } finally {
    await db.close()
  }
})

app.get("/users/:id/machines", async c => {
  const userId = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  const stored = await db.read(userId).finally(db.close)
  if (!stored) return c.json({ error: "not_connected" }, 404)
  const apiKey = await openKey(c.env.KEYRING, userId, stored)
  try {
    return c.json({ machines: await listMachines(apiKey) })
  } catch {
    return c.json({ error: "boxd_unavailable" }, 502)
  }
})

export default app
