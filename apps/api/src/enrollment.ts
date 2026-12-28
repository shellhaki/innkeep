import { connect } from "@innkeep/db"
import { facts } from "@innkeep/drivers"
import { z } from "zod"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { digest } from "./metrics"
import { seal, openKey } from "./keys"
import { enabled, manageTunnel } from "./tunnel"
import type { Bindings } from "./index"

const key = z.string().regex(/^[a-f0-9]{64}$/)
const redeem = z.strictObject({ code: z.string().regex(/^[a-f0-9]{96}$/), key, metrics: key })
const finish = z.strictObject({ id: z.string().regex(/^[a-f0-9]{32}$/), key })
const uuid = (id: string) => id.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
export const enrollment = new Hono<{ Bindings: Bindings }>()
enrollment.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store")
  if (c.req.header("Cookie") || c.req.header("Origin")) return c.body(null, 403)
  if (!enabled(c.env)) return c.body(null, 503)
  return next()
})
enrollment.use("*", bodyLimit({ maxSize: 1024, onError: (c) => c.body(null, 413) }))
enrollment.post("/redeem", async (c) => {
  const input = redeem.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const { code, key, metrics } = input.data
  const id = uuid(code),
    proof = await digest(code)
  const db = await connect(c.env.DB.connectionString)
  try {
    const user = await db.connectors.owner(id, proof)
    if (!user) return c.body(null, 403)
    // Arm the cleanup before anything exists to clean, even if this request disappears.
    await c.env.RUNNER.getByName("cleanup").cleanLater()
    const sealed = { ...(await seal(c.env, user + ":" + id, key)), confirmation: await digest(key) }
    if (!(await db.connectors.redeem(user, id, proof, sealed))) return c.body(null, 403)
    // The expiry is durable before the first side effect, even if this request disappears.
    const result = await c.env.METRICS.getByName("own-" + code.slice(0, 32)).fetch(
      "https://metrics/collector",
      { method: "PUT", body: await digest(metrics) },
    )
    if (!result.ok) return c.body(null, 503)
    return c.text(await manageTunnel(c.env, id))
  } finally {
    await db.close()
  }
})
enrollment.post("/finish", async (c) => {
  const input = finish.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const id = uuid(input.data.id)
  const db = await connect(c.env.DB.connectionString)
  try {
    const pending = await db.connectors.pending(id, await digest(input.data.key))
    if (!pending) return c.body(null, 403)
    const key = await openKey(c.env, pending.user + ":" + id, pending.sealed)
    const info = await facts(id, key).catch(() => null)
    if (!info) return c.body(null, 503)
    return c.body(null, (await db.connectors.finish(pending.user, id, info.vcpu, info.memory)) ? 204 : 409)
  } finally {
    await db.close()
  }
})

export async function cleanExpired(env: Bindings) {
  const db = await connect(env.DB.connectionString)
  try {
    for (const { id, user } of await db.connectors.expired()) {
      try {
        await manageTunnel(env, id, true)
        const reset = await env.METRICS.getByName("own-" + id.replaceAll("-", "")).fetch(
          "https://metrics/reset",
          { method: "DELETE" },
        )
        if (reset.ok) await db.connectors.forget(user, id)
      } catch {
        console.error("Server cleanup will retry")
      }
    }
    return await db.connectors.unfinished()
  } finally {
    await db.close()
  }
}
