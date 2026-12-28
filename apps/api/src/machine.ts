import type { Host, connect } from "@innkeep/db"
import type { Bindings } from "./index"
import { openKey } from "./keys"

type Db = Awaited<ReturnType<typeof connect>>
export async function machineKey(db: Db, env: Bindings, user: string, host: Pick<Host, "id" | "memory">) {
  const stored = host.memory ? await db.connectors.key(user, host.id) : await db.read(user)
  if (!stored) return
  return openKey(env, host.memory ? user + ":" + host.id : user, stored)
}

export const slots = (host: Host) => (host.memory ? host.services.map((s) => s.slot) : undefined)
