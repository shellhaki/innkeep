import type { Agent, Access, AgentKind } from "../../shared/agent-state"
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
  /** The email that signs in first, when it is not the app's default account. */
  admin?: string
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
  agent?: AgentKind
  op?: "install" | "update" | "start" | "stop" | "restart" | "remove" | "finish" | "keys"
  action:
    | "agent"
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
  memory?: number | null
  id: string
  name: string
  region: string
  vcpu: number
  remote: string | null
  revision: string
  services: App[]
  agents?: Agent[]
  access?: Access
  job: Job | null
}

const fields = "id,name,region,vcpu,memory,remote,revision,services,job,agents,access"
export function hosts(db: Client, user: string) {
  return {
    async ticket(hash:string, revision:string, consume:boolean) {
      if (consume) return (await db.query(
        "DELETE FROM terminal_tickets WHERE user_id=$1 AND hash=$2 AND revision=$3 AND expires>now()",
        [user,hash,revision])).rowCount === 1
      await db.query("DELETE FROM terminal_tickets WHERE user_id=$1 AND expires<=now()", [user])
      return (await db.query(
        "INSERT INTO terminal_tickets(user_id,hash,revision) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [user,hash,revision])).rowCount === 1
    },
    async log(h: Host, step: string) {
      await db.query(
        `INSERT INTO host_events(user_id,operation,machine,subject,step,own)
 SELECT user_id,revision,name,coalesce(job->>'agent',job->>'service',name),$4,memory IS NOT NULL FROM hosts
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
        `UPDATE hosts SET revision=$4,remote=$5,services=$6,job=$7,vcpu=$8,agents=$9,access=$10,memory=$11
 WHERE user_id=$1 AND id=$2 AND revision=$3`,
        [
          user,
          h.id,
          expected,
          h.revision,
          h.remote,
          JSON.stringify(h.services),
          h.job,
          h.vcpu,
          JSON.stringify(h.agents ?? []),
          h.access ?? { keys: [] },
          h.memory ?? null,
        ],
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
        `WITH removed AS (DELETE FROM hosts WHERE user_id=$1 AND id=$2 AND revision=$3
 AND services='[]' AND agents='[]' AND job->>'action'='delete' RETURNING id), forgotten AS (DELETE FROM connectors WHERE user_id=$1 AND id IN (SELECT id FROM removed)) SELECT id FROM removed`,
        [user, h.id, h.revision],
      )
      return result.rowCount === 1
    },
  }
}
