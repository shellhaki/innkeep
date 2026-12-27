import type { Client } from "pg"

export type UpgradeState = "rehearsing" | "awaiting_confirmation" | "applying" | "expired" |
  "failed" | "succeeded" | "rolled_back" | "recovery_required"

export function upgrades(db: Client, userId: string, serviceId: string) {
  return {
    async reserve(requestId: string, targetImage: string) {
      await db.query(
        `INSERT INTO upgrades (user_id, service_id, request_id, target_image)
         SELECT user_id, id, $3, $4 FROM services
         WHERE user_id = $1 AND id = $2 AND state = 'ready' AND machine_id IS NOT NULL FOR UPDATE
         ON CONFLICT DO NOTHING`,
        [userId, serviceId, requestId, targetImage],
      )
      const result = await db.query<{ id: string; state: UpgradeState }>(
        `SELECT id, state FROM upgrades WHERE user_id = $1 AND service_id = $2 AND request_id = $3`,
        [userId, serviceId, requestId],
      )
      return result.rows[0]
    },
    async get(id: string) {
      const result = await db.query<{
        id: string; state: UpgradeState; target_image: string; machine_id: string; kind: string
        expires_at: Date | null; confirmable: boolean
      }>(
        `SELECT u.id, u.state, u.target_image, u.expires_at, s.machine_id, s.kind,
           (u.state = 'awaiting_confirmation' AND u.expires_at > now()) AS confirmable
         FROM upgrades u JOIN services s ON s.id = u.service_id AND s.user_id = u.user_id
         WHERE u.user_id = $1 AND u.service_id = $2 AND u.id = $3`,
        [userId, serviceId, id],
      )
      return result.rows[0]
    },
    async set(id: string, state: UpgradeState) {
      const result = await db.query(
        `UPDATE upgrades SET state = $4,
           expires_at = CASE WHEN $4 = 'awaiting_confirmation'
             THEN coalesce(expires_at, now() + interval '24 hours') ELSE expires_at END
         WHERE user_id = $1 AND service_id = $2 AND id = $3
           AND (state = $4 OR $4 <> 'applying' OR (state = 'awaiting_confirmation' AND expires_at > now()))`,
        [userId, serviceId, id, state],
      )
      if (!result.rowCount) throw new Error("Invalid upgrade transition")
    },
  }
}
