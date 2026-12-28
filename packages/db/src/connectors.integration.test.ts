import { expect, it, vi } from "vitest"
import { Client } from "pg"
import { connect } from "./index"
import { cleanExpired } from "../../../apps/api/src/enrollment"
import type { Bindings } from "../../../apps/api/src/index"

const url = process.env.INNKEEP_TEST_DATABASE_URL
it.skipIf(!url)(
  "expires unused codes, spends a code atomically and retries abandoned tunnel cleanup",
  async () => {
    const db = await connect(url!),
      peer = await connect(url!)
    const inspect = new Client({ connectionString: url! })
    await inspect.connect()
    const user = crypto.randomUUID(),
      other = crypto.randomUUID(),
      id = crypto.randomUUID(),
      proof = crypto.randomUUID()
    const sealed = { outer: 1, version: 1, ciphertext: "test", iv: "test" }
    try {
      await inspect.query("INSERT INTO accounts(id,email) VALUES ($1,$2),($3,$4)", [
        user,
        user + "@example.test",
        other,
        other + "@example.test",
      ])
      expect(await db.connectors.issue(user, id, "studio", proof)).toBe(true)
      const { rows } = await inspect.query(
        "SELECT expires BETWEEN now()+interval '14 minutes' AND now()+interval '15 minutes' AS valid FROM connectors WHERE user_id=$1 AND id=$2",
        [user, id],
      )
      expect(rows[0].valid).toBe(true)
      const expire = () =>
        inspect.query("UPDATE connectors SET expires=now()-interval '1 minute' WHERE user_id=$1 AND id=$2", [
          user,
          id,
        ])
      await expire()
      expect(await db.connectors.redeem(user, id, proof, sealed)).toBe(false)
      const replaced = crypto.randomUUID()
      expect(await db.connectors.issue(user, replaced, "studio", crypto.randomUUID())).toBe(true)
      expect(await db.connectors.issue(user, id, "studio", proof)).toBe(true)
      expect((await inspect.query("SELECT 1 FROM connectors WHERE id=$1", [replaced])).rowCount).toBe(0)
      expect(await db.connectors.redeem(other, id, proof, sealed)).toBe(false)
      const claims = await Promise.all([db, peer].map((c) => c.connectors.redeem(user, id, proof, sealed)))
      expect(claims.filter(Boolean)).toHaveLength(1)
      expect(await db.connectors.owner(id, proof)).toBeUndefined()
      await expire()
      expect(await db.connectors.finish(user, id, 1, 4096)).toBe(false)
      const tunnel = crypto.randomUUID()
      const record = "e".repeat(32)
      let first = true
      const removed: string[] = []
      const fixture = vi.fn(async (target: string, init: RequestInit) => {
        const u = new URL(target)
        const ok = (result: unknown) => Response.json({ success: true, result })
        if (init.method === "DELETE") {
          if (first) {
            first = false
            return new Response(null, { status: 503 })
          }
          removed.push(u.pathname.split("/").at(-1)!)
          return ok(null)
        }
        if (u.pathname.endsWith("/cfd_tunnel")) return ok([{ id: tunnel, name: "innkeep-" + id }])
        if (u.pathname.endsWith("/dns_records"))
          return ok([
            {
              name: "ik" + id.replaceAll("-", "") + ".innkeep.tech",
              id: record,
              type: "CNAME",
              content: tunnel + ".cfargotunnel.com",
              proxied: true,
            },
          ])
        throw Error()
      })
      vi.stubGlobal("fetch", fixture)
      const env = {
        DB: { connectionString: url },
        CF_ACCOUNT_ID: "test",
        CF_API_TOKEN: "dummy",
        CF_ZONE_ID: "fixture",
        METRICS: { getByName: () => ({ fetch: async () => new Response() }) },
      } as unknown as Bindings
      expect(await db.connectors.issue(user, crypto.randomUUID(), "studio", crypto.randomUUID())).toBe(false)
      expect(await cleanExpired(env)).toBe(true)
      expect(await db.connectors.expired()).toContainEqual({ user, id })
      await cleanExpired(env)
      expect(removed).toEqual([record, "connections", tunnel])
      expect(await db.connectors.expired()).not.toContainEqual({ user, id })
    } finally {
      vi.unstubAllGlobals()
      await Promise.all([inspect.end(), db.close(), peer.close()])
    }
  },
)
