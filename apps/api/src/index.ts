import { admin } from "./admin"
import { enrollment } from "./enrollment"
import { browser } from "./hosts"
import { upgradeRoutes } from "./upgrade-routes"
import { connect } from "@innkeep/db"
import { serviceKind } from "./catalog"
import { catalog, listMachines, serviceDriver } from "@innkeep/drivers"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { verify } from "hono/jwt"
import { z } from "zod"
import { machineId } from "./metrics"
import { openKey, seal } from "./keys"

export type Bindings = {
  HOSTS: Workflow<import("./hosts").Operation>
  RUNNER: DurableObjectNamespace<import("./runner").Runner>
  METRICS: DurableObjectNamespace
  METRICS_ORIGIN?: string
  PROVISION: Workflow<import("./workflow").Provision>
  UPGRADE: Workflow<import("./upgrade").Upgrade>
  DB: { connectionString: string }
  KEYRING: string
  QUANTUM_KEYRING: string
  SERVICE_SECRET: string
  ADMIN_USERNAME?: string
  ADMIN_PASSWORD?: string
  EMAIL_FROM?: string
  CF_ACCOUNT_ID?: string
  CF_API_TOKEN?: string
  CF_ZONE_ID?: string
  RESEND_API_KEY?: string
}

const identity = z.object({ sub: z.uuid(), exp: z.number().int() })
const credentials = z.strictObject({ apiKey: z.string().regex(/^bxd_[A-Za-z0-9_-]+$/).max(512) })
const app = new Hono<{ Bindings: Bindings; Variables: { userId: string } }>()

app.onError((error, c) => {
  // The type alone. A message could hold a key.
  console.error("Request failed", new URL(c.req.url).pathname.split("/")[1], error.name)
  return c.json({ error: "request_failed" }, 500)
})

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
  const key = await seal(c.env, userId, input.data.apiKey)
  try {
    await listMachines(input.data.apiKey)
  } catch {
    return c.json({ error: "boxd_unavailable" }, 502)
  }
  const db = await connect(c.env.DB.connectionString)
  try {
    if (!await db.save(userId, key)) return c.json({ error: "provisioning_active" }, 409)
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
  const apiKey = await openKey(c.env, userId, stored)
  try {
    return c.json({ machines: await listMachines(apiKey) })
  } catch {
    return c.json({ error: "boxd_unavailable" }, 502)
  }
})

app.get("/users/:id/catalog", c => c.json({
  templates: Object.values(catalog).filter(r => r.legacy).map(({ name, keepAwake, version }) => ({
    name, keepAwake, version,
  })),
}))

app.get("/users/:id/services", async c => {
  const db = await connect(c.env.DB.connectionString)
  const services = await db.services(c.get("userId")).list().finally(db.close)
  return c.json({ services })
})

app.post("/users/:id/services/:kind", async c => {
  const kind = serviceKind.safeParse(c.req.param("kind"))
  if (!kind.success || !catalog[kind.data].legacy) return c.body(null, 404)
  const requestId = z.uuid().safeParse(c.req.header("Idempotency-Key"))
  if (!requestId.success) return c.json({ error: "missing_request_id" }, 400)
  const userId = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  const service = await db.services(userId).reserve(requestId.data, kind.data).finally(db.close)
  if (!service) return c.json({ error: "connection_or_request_conflict" }, 409)
  if (service.state === "pending") {
    try {
      await c.env.PROVISION.create({ id: service.id, params: { userId, serviceId: service.id, kind: kind.data } })
    } catch {
      try {
        const existing = await c.env.PROVISION.get(service.id)
        await existing.status()
      } catch {
        return c.json({ error: "retry_with_same_id" }, 503)
      }
    }
  }
  return c.json(service, 202)
})

app.get("/users/:id/services/:serviceId", async c => {
  const serviceId = z.uuid().safeParse(c.req.param("serviceId"))
  if (!serviceId.success) return c.body(null, 400)
  const db = await connect(c.env.DB.connectionString)
  const service = await db.services(c.get("userId")).get(serviceId.data).finally(db.close)
  if (!service) return c.body(null, 404)
  return c.json(service)
})

const confirmation = z.strictObject({ name: z.string().regex(/^ik-[0-9a-f]{16}$/) })

app.delete("/users/:id/services/:serviceId", bodyLimit({ maxSize: 256, onError: c => c.body(null, 413) }), async c => {
  const id = z.uuid().safeParse(c.req.param("serviceId"))
  const input = confirmation.safeParse(await c.req.json().catch(() => null))
  if (!id.success || !input.success) return c.body(null, 400)
  const userId = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  try {
    const services = db.services(userId)
    const job = await services.beginDelete(id.data, input.data.name)
    if (!job) return c.json({ error: "deletion_refused" }, 409)
    if (job.state === "deleted") return c.body(null, 204)
    const key = await db.read(userId)
    if (!key) return c.body(null, 409)
    const apiKey = await openKey(c.env, userId, key)
    const driver = serviceDriver(apiKey, id.data, serviceKind.parse(job.kind))
    await driver.destroy(job.machine_id)
    const result = await c.env.METRICS.getByName(job.machine_id).fetch("https://metrics/reset", { method: "DELETE" })
    if (!result.ok) throw new Error("Metrics cleanup failed")
    await services.finishDelete(id.data)
    return c.body(null, 204)
  } catch {
    return c.json({ error: "retry_deletion" }, 503)
  } finally {
    await db.close()
  }
})

app.post("/users/:id/metrics/:machine/ticket", async c => {
  const machine = machineId.safeParse(c.req.param("machine"))
  if (!machine.success) return c.body(null, 400)
  const db = await connect(c.env.DB.connectionString)
  const owned = await db.services(c.get("userId")).ownsMachine(machine.data).finally(db.close)
  if (!owned) return c.body(null, 404)
  return c.env.METRICS.getByName(machine.data).fetch("https://metrics/ticket", {
    method: "POST", headers: { "X-Innkeep-Ticket": c.req.header("X-Innkeep-Ticket") ?? "" },
  })
})

app.post("/metrics/:machine/samples", bodyLimit({ maxSize: 1024, onError: c => c.body(null, 413) }), async c => {
  const machine = machineId.safeParse(c.req.param("machine"))
  if (!machine.success) return c.body(null, 400)
  return c.env.METRICS.getByName(machine.data).fetch("https://metrics/samples", {
    method: "POST", headers: { Authorization: c.req.header("Authorization") ?? "" },
    body: await c.req.text(),
  })
})

app.get("/metrics/:machine/live", c => {
  const machine = machineId.safeParse(c.req.param("machine"))
  if (!machine.success) return c.body(null, 400)
  return c.env.METRICS.getByName(machine.data).fetch(new Request("https://metrics/live", c.req.raw))
})

app.route("/connect", enrollment)
// Before the user routes, which would ask for a user session.
app.route("/browser/admin", admin)
app.route("/browser", browser)
app.route("/users/:id/services/:service/upgrades", upgradeRoutes)

export default app
