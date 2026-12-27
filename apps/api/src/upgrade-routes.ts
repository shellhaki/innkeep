import { connect } from "@innkeep/db"
import { serviceKind } from "./catalog"
import { catalog } from "@innkeep/drivers"
import { Hono } from "hono"
import { z } from "zod"
import type { Bindings } from "./index"

const ids = z.object({ service: z.uuid(), upgrade: z.uuid() })
export const upgradeRoutes = new Hono<{ Bindings: Bindings; Variables: { userId: string } }>()

upgradeRoutes.post("/", async c => {
  const service = z.uuid().safeParse(c.req.param("service"))
  const request = z.uuid().safeParse(c.req.header("Idempotency-Key"))
  if (!service.success || !request.success) return c.body(null, 400)
  const userId = c.get("userId")
  const serviceId = service.data
  const db = await connect(c.env.DB.connectionString)
  let job
  let kind
  try {
    const current = await db.services(userId).get(serviceId)
    if (!current) return c.body(null, 404)
    kind = serviceKind.parse(current.kind)
    if (!catalog[kind].previousImage) return c.body(null, 409)
    job = await db.upgrades(userId, serviceId).reserve(request.data, catalog[kind].targetImage)
  } finally {
    await db.close()
  }
  if (!job) return c.json({ error: "service_unavailable" }, 409)
  if (job.state === "rehearsing") {
    try {
      await c.env.UPGRADE.create({ id: job.id, params: { userId, serviceId, upgradeId: job.id, kind } })
    } catch {
      try {
        const instance = await c.env.UPGRADE.get(job.id)
        await instance.status()
      } catch {
        return c.json({ error: "retry_with_same_id" }, 503)
      }
    }
  }
  return c.json(job, 202)
})

upgradeRoutes.get("/:upgrade", async c => {
  const params = ids.safeParse(c.req.param())
  if (!params.success) return c.body(null, 400)
  const { service, upgrade } = params.data
  const db = await connect(c.env.DB.connectionString)
  const job = await db.upgrades(c.get("userId"), service).get(upgrade).finally(db.close)
  if (!job) return c.body(null, 404)
  return c.json({
    id: job.id, state: job.state, target: job.target_image, expiresAt: job.expires_at,
    confirmable: job.confirmable,
  })
})

upgradeRoutes.post("/:upgrade/confirm", async c => {
  const params = ids.safeParse(c.req.param())
  if (!params.success) return c.body(null, 400)
  const { service, upgrade } = params.data
  const db = await connect(c.env.DB.connectionString)
  const job = await db.upgrades(c.get("userId"), service).get(upgrade).finally(db.close)
  if (!job) return c.body(null, 404)
  const release = catalog[serviceKind.parse(job.kind)]
  if (!release.previousImage || !job.confirmable || job.target_image !== release.targetImage) return c.body(null, 409)
  const instance = await c.env.UPGRADE.get(job.id)
  await instance.sendEvent({ type: "confirm", payload: { upgradeId: job.id } })
  return c.body(null, 202)
})
