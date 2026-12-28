import type { Client } from "pg"
import type { Host, App } from "./hosts"

export function addresses(db: Client) {
  return {
    // The public directory provides the tenant id. Never read a machine by hostname alone.
    async resolve(name: string) {
      return (
        await db.query<Pick<Host, "id" | "memory" | "revision" | "job"> & { user_id: string; app: App }>(
          `SELECT h.user_id,h.id,h.memory,h.revision,h.job,s AS app FROM addresses a JOIN hosts h
         ON h.user_id=a.user_id AND h.id=a.host_id,
         jsonb_array_elements(h.services) s
         WHERE a.hostname=$1 AND a.active AND s->>'name'=a.service`,
          [name],
        )
      ).rows[0]
    },
    async issue(user: string, free: string, token: string, issuedAt = new Date()) {
      await db.query("DELETE FROM setup_access WHERE user_id=$1 AND expires<=now()", [user])
      return (
        (
          await db.query(
            `INSERT INTO setup_access(user_id,free,token,expires)
        SELECT user_id,hostname,$3,$4::timestamptz+interval '30 seconds' FROM addresses
        WHERE user_id=$1 AND hostname=$2`,
            [user, free, token, issuedAt],
          )
        ).rowCount === 1
      )
    },
    async exchange(user: string, free: string, token: string, session: string) {
      return (
        (
          await db.query(
            `UPDATE setup_access SET token=$4,redeemed=true,expires=now()+interval '30 minutes'
        WHERE user_id=$1 AND free=$2 AND token=$3 AND NOT redeemed AND expires>now()`,
            [user, free, token, session],
          )
        ).rowCount === 1
      )
    },
    async valid(user: string, free: string, token: string) {
      return (
        (
          await db.query(
            `SELECT 1 FROM setup_access WHERE user_id=$1 AND free=$2
        AND token=$3 AND redeemed AND expires>now()`,
            [user, free, token],
          )
        ).rowCount === 1
      )
    },
  }
}
