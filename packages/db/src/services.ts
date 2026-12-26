import type { Client } from "pg"

export function services(db: Client, userId: string) {
  return {
    async ownsMachine(machineId: string) {
      const result = await db.query(
        "SELECT 1 FROM services WHERE user_id = $1 AND machine_id = $2 AND state = 'ready'",
        [userId, machineId],
      )
      return result.rowCount === 1
    },
    async reserve(requestId: string) {
      const { rows } = await db.query<{ id: string; state: string }>(
        `INSERT INTO services (user_id, request_id)
         SELECT user_id, $2 FROM boxd_connections WHERE user_id = $1
         ON CONFLICT (user_id, request_id) DO UPDATE SET request_id = excluded.request_id
         WHERE services.user_id = $1 RETURNING id, state`,
        [userId, requestId],
      )
      return rows[0]
    },
    async get(id: string) {
      const { rows } = await db.query<{ id: string; state: string; url: string | null; steps: string[] }>(
        `SELECT s.id, s.state, CASE WHEN s.state = 'ready' THEN s.url END AS url,
           ARRAY(SELECT step FROM job_steps WHERE user_id = $1 AND service_id = $2
             AND finished_at IS NOT NULL ORDER BY started_at) AS steps
         FROM services s WHERE s.user_id = $1 AND s.id = $2`,
        [userId, id],
      )
      return rows[0]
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
