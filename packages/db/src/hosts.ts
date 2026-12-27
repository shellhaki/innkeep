import type { Client } from "pg"

export type App = {
  name: string
  kind: keyof typeof import("../../shared/catalog").catalog
  phase:
    | "Running"
    | "Stopped"
    | "Starting"
    | "Failed"
    | "Awaiting approval"
    | "Rehearsing"
    | "Applying"
    | "Restored"
  slot: number
  version: string
  changed: number
  free?: string
  published?: boolean
  domains?: {
    name: string
    id?: string
    status: "waiting for DNS" | "issuing certificate" | "active" | "problem"
  }[]
  url?: string
}
export type Job = {
  vcpu?: number
  domain?: string
  primary?: string
  action:
    | "resize"
    | "publish"
    | "bind"
    | "unbind"
    | "check"
    | "create"
    | "delete"
    | "install"
    | "start"
    | "stop"
    | "restart"
    | "remove"
    | "rehearse"
  service?: string
  failed?: boolean
  reason?: string
}
export type Host = {
  id: string
  name: string
  region: string
  vcpu: number
  remote: string | null
  revision: string
  services: App[]
  job: Job | null
}

const fields = "id,name,region,vcpu,remote,revision,services,job"
export function hosts(db: Client, user: string) {
  return {
    async log(h: Host, step: string) {
      await db.query(
        `INSERT INTO host_events(user_id,operation,machine,subject,step)
 SELECT user_id,revision,name,coalesce(job->>'service',name),$4 FROM hosts
 WHERE user_id=$1 AND id=$2 AND revision=$3 ON CONFLICT DO NOTHING`,
        [user, h.id, h.revision, step],
      )
    },
    async events() {
      const result = await db.query<{ machine: string; name: string; text: string; at: number }>(
        `SELECT machine,subject AS name,step AS text,
 (extract(epoch FROM recorded_at)*1000)::float8 AS at FROM host_events WHERE user_id=$1
 ORDER BY recorded_at DESC,operation,step LIMIT 100`,
        [user],
      )
      return result.rows
    },
    async list() {
      return (await db.query<Host>(`SELECT ${fields} FROM hosts WHERE user_id=$1 ORDER BY name`, [user])).rows
    },
    async create(input: Pick<Host, "name" | "region" | "vcpu">) {
      const result = await db.query<Host>(
        `INSERT INTO hosts(user_id,name,region,vcpu,job)
 SELECT user_id,$2,$3,$4,'{"action":"create"}'::jsonb FROM boxd_connections WHERE user_id=$1
 ON CONFLICT DO NOTHING RETURNING ${fields}`,
        [user, input.name, input.region, input.vcpu],
      )
      return result.rows[0]
    },
    async write(h: Host, expected: string) {
      const result = await db.query(
        `UPDATE hosts SET revision=$4,remote=$5,services=$6,job=$7,vcpu=$8
 WHERE user_id=$1 AND id=$2 AND revision=$3`,
        [user, h.id, expected, h.revision, h.remote, JSON.stringify(h.services), h.job, h.vcpu],
      )
      return result.rowCount === 1
    },
    /** Marks an unfinished job as failed. A finished or already failed job is left alone. */
    async fail(id: string, revision: string, reason: string) {
      const h = (await this.list()).find((host) => host.id === id && host.revision === revision)
      if (!h?.job || h.job.failed) return false
      const { action, service } = h.job
      await this.log(h, action + " failed")
      const app = h.services.find((s) => s.name === service)
      if (app && (action === "install" || action === "rehearse")) app.phase = "Failed"
      const result = await db.query(
        `UPDATE hosts SET services=$4,job=$5
 WHERE user_id=$1 AND id=$2 AND revision=$3 AND job IS NOT NULL AND NOT job ? 'failed'`,
        [user, id, revision, JSON.stringify(h.services), { ...h.job, failed: true, reason }],
      )
      return result.rowCount === 1
    },
    async remove(h: Host) {
      const result = await db.query(
        `DELETE FROM hosts WHERE user_id=$1 AND id=$2 AND revision=$3
 AND services='[]' AND job->>'action'='delete'`,
        [user, h.id, h.revision],
      )
      return result.rowCount === 1
    },
  }
}
