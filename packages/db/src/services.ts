import type { Client } from "pg"

type Service = { id: string; kind: string; name: string; state: string; url: string | null }

export function services(db: Client, userId: string) {
  return {
    async ownsMachine(machineId: string) {
      const result = await db.query(
        "SELECT 1 FROM services WHERE user_id = $1 AND machine_id = $2 AND state = 'ready'",
        [userId, machineId],
      )
      return result.rowCount === 1
    },
    async list() {
      const result = await db.query<Service>(
        `SELECT id, kind, name, state, CASE WHEN state = 'ready' THEN url END AS url
         FROM services WHERE user_id = $1 AND state <> 'deleted' ORDER BY name`,
        [userId],
      )
      return result.rows
    },
    async reserve(requestId: string, kind: string) {
      const { rows } = await db.query<Omit<Service, "url">>(
        `INSERT INTO services (user_id, request_id, kind)
         SELECT user_id, $2, $3 FROM boxd_connections WHERE user_id = $1
         ON CONFLICT (user_id, request_id) DO UPDATE SET request_id = excluded.request_id
         WHERE services.user_id = $1 AND services.kind = $3 RETURNING id, state, kind, name`,
        [userId, requestId, kind],
      )
      return rows[0]
    },
    async get(id: string) {
      const { rows } = await db.query<Service & { steps: string[] }>(
        `SELECT s.id, s.kind, s.name, s.state, CASE WHEN s.state = 'ready' THEN s.url END AS url,
           ARRAY(SELECT step FROM job_steps WHERE user_id = $1 AND service_id = $2
             AND finished_at IS NOT NULL ORDER BY started_at) AS steps
         FROM services s WHERE s.user_id = $1 AND s.id = $2`,
        [userId, id],
      )
      return rows[0]
    },
    async beginDelete(id: string, name: string) {
      await db.query("BEGIN")
      try {
        const { rows } = await db.query<{ machine_id: string; state: string; kind: string }>(
          `SELECT machine_id, state, kind FROM services
           WHERE user_id = $1 AND id = $2 AND name = $3 AND machine_id IS NOT NULL
             AND state IN ('ready', 'deleting', 'deleted') FOR UPDATE`,
          [userId, id, name],
        )
        const service = rows[0]
        if (service?.state === "ready") {
          const result = await db.query(
            `UPDATE services SET state = 'deleting', url = NULL
             WHERE user_id = $1 AND id = $2 AND NOT EXISTS (
               SELECT 1 FROM upgrades WHERE user_id = $1 AND service_id = $2
                 AND state IN ('rehearsing', 'awaiting_confirmation', 'applying', 'recovery_required')
             )`,
            [userId, id],
          )
          if (!result.rowCount) {
            await db.query("ROLLBACK")
            return
          }
        }
        await db.query("COMMIT")
        return service
      } catch (error) {
        await db.query("ROLLBACK")
        throw error
      }
    },
    async finishDelete(id: string) {
      await db.query(
        "UPDATE services SET state = 'deleted' WHERE user_id = $1 AND id = $2 AND state = 'deleting'",
        [userId, id],
      )
    },
    async progress(id: string, step: string, done: boolean) {
      await db.query(
        `INSERT INTO job_steps (user_id, service_id, step, finished_at)
         VALUES ($1, $2, $3, CASE WHEN $4 THEN now() END)
         ON CONFLICT (user_id, service_id, step) DO UPDATE
         SET finished_at = coalesce(job_steps.finished_at, excluded.finished_at)
         WHERE job_steps.user_id = $1`,
        [userId, id, step, done],
      )
    },
    async update(id: string, state: "pending" | "ready" | "failed" | "cleanup_required", machineId?: string, url?: string) {
      const result = await db.query(
        `UPDATE services SET state = $3, machine_id = coalesce($4, machine_id), url = $5
         WHERE user_id = $1 AND id = $2`,
        [userId, id, state, machineId, url],
      )
      if (!result.rowCount) throw new Error("Unknown service")
    },
  }
}
