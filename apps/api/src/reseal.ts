import { connect } from "@innkeep/db"
import { reseal } from "./keys"

type Db = Pick<Awaited<ReturnType<typeof connect>>, "stale" | "rewrap">

/** Moves every saved key to the active post-quantum key, without decrypting the Boxd key inside. */
export async function resealAll(db: Db, config: string) {
  const { active } = JSON.parse(config) as { active: number }
  const rows = await db.stale(active)
  let moved = 0
  for (const { user, key } of rows) {
    if (await db.rewrap(user, key, await reseal(config, user, key))) moved++
  }
  return { found: rows.length, moved }
}
