import type { Client } from "pg"

export type Growth = { day: string; users: number; machines: number; installs: number }
export type Overview = {
  users: { total: number; recent: number; connected: number }
  machines: { boxd: number; own: number; vcpu: number; memory: number; regions: Record<string, number> }
  boxd: { hours: number; created: number }
  services: { phase: string; count: number }[]
  agents: { phase: string; count: number }[]
  top: { type: "app" | "agent"; kind: string; count: number }[]
  installs: { done: number; failed: number }
  growth: Growth[]
  recent: { text: string; at: number; type: "app" | "agent" | "machine"; kind: string | null }[]
}
export type Node = { remote: string; region: string; vcpu: number; memory: number | null }

/**
 * The only queries that read across users. They return counts, never an email, a user id
 * or a name that somebody typed. Call them only after an administrator session check.
 */
export function admin(db: Client) {
  return {
    async attempt(ip: string) {
      return (
        (
          await db.query(
            `INSERT INTO login_limits(bucket) VALUES ('admin:'||$1)
 ON CONFLICT(bucket) DO UPDATE SET
 hits=CASE WHEN login_limits.expires<=now() THEN 1 ELSE login_limits.hits+1 END,
 expires=CASE WHEN login_limits.expires<=now() THEN excluded.expires ELSE login_limits.expires END
 WHERE login_limits.hits<10 OR login_limits.expires<=now()`,
            [ip],
          )
        ).rowCount === 1
      )
    },
    async start(hash: string, ip: string) {
      await db.query("DELETE FROM admin_sessions WHERE expires<=now()")
      await db.query("INSERT INTO admin_sessions(token_hash) VALUES($1)", [hash])
      await db.query("DELETE FROM login_limits WHERE bucket='admin:'||$1", [ip])
    },
    async session(hash: string) {
      return !!(await db.query("SELECT 1 FROM admin_sessions WHERE token_hash=$1 AND expires>now()", [hash])).rowCount
    },
    async end(hash: string) {
      await db.query("DELETE FROM admin_sessions WHERE token_hash=$1", [hash])
    },
    async nodes(limit: number) {
      return (
        await db.query<Node>(
          "SELECT remote,region,vcpu,memory FROM hosts WHERE remote IS NOT NULL ORDER BY created_at NULLS FIRST,id LIMIT $1",
          [limit],
        )
      ).rows
    },
    async overview() {
      const result = await db.query<{ data: Overview }>(`
WITH live AS (SELECT * FROM hosts WHERE remote IS NOT NULL),
apps AS (SELECT s->>'kind' AS kind, s->>'phase' AS phase FROM hosts, jsonb_array_elements(services) s),
bots AS (SELECT a->>'kind' AS kind, a->>'phase' AS phase FROM hosts, jsonb_array_elements(agents) a),
-- A machine runs from its creation to the first deletion recorded after it, or until now.
runs AS (SELECT c.recorded_at AS started, coalesce((SELECT min(d.recorded_at) FROM host_events d
   WHERE d.user_id=c.user_id AND d.machine=c.machine AND d.step='Machine deleted' AND NOT d.own
   AND d.recorded_at>c.recorded_at), now()) AS ended
 FROM host_events c WHERE c.step='Machine created' AND NOT c.own),
points AS (
 SELECT 'user' AS type, created_at AS at FROM accounts
 UNION ALL SELECT 'machine', started FROM runs
 UNION ALL SELECT 'machine', created_at FROM live WHERE memory IS NOT NULL
 UNION ALL SELECT 'install', recorded_at FROM host_events WHERE step IN ('Installed','Agent installed')),
growth AS (SELECT to_char(day,'YYYY-MM-DD') AS day,
   count(*) FILTER (WHERE type='user')::int AS users,
   count(*) FILTER (WHERE type='machine')::int AS machines,
   count(*) FILTER (WHERE type='install')::int AS installs
 FROM generate_series(date_trunc('day',now() AT TIME ZONE 'UTC')-interval '29 days',
   date_trunc('day',now() AT TIME ZONE 'UTC'),interval '1 day') day
 LEFT JOIN points ON at IS NULL OR at AT TIME ZONE 'UTC'<day+interval '1 day' GROUP BY day),
top AS (SELECT 'app' AS type, kind, count(*)::int AS count FROM apps GROUP BY kind
 UNION ALL SELECT 'agent', kind, count(*)::int FROM bots GROUP BY kind),
recent AS (SELECT e.step AS text, (extract(epoch FROM e.recorded_at)*1000)::float8 AS at,
   CASE WHEN e.step ILIKE 'agent %' THEN 'agent' WHEN e.subject=e.machine OR e.step LIKE 'SSH %' THEN 'machine' ELSE 'app' END AS type,
   CASE WHEN e.step ILIKE 'agent %' THEN e.subject ELSE (SELECT s->>'kind' FROM hosts h,
     jsonb_array_elements(h.services) s WHERE h.user_id=e.user_id AND h.name=e.machine
     AND s->>'name'=e.subject AND e.subject<>e.machine LIMIT 1) END AS kind
 FROM host_events e WHERE e.step NOT LIKE 'Completed%' ORDER BY e.recorded_at DESC, e.operation, e.step LIMIT 10)
SELECT json_build_object(
 'users', (SELECT json_build_object('total',count(*),
   'recent',count(*) FILTER (WHERE created_at>now()-interval '7 days'),
   'connected',count(*) FILTER (WHERE EXISTS (SELECT 1 FROM live WHERE user_id=accounts.id))) FROM accounts),
 'machines', (SELECT json_build_object('boxd',count(*) FILTER (WHERE memory IS NULL),
   'own',count(*) FILTER (WHERE memory IS NOT NULL),'vcpu',coalesce(sum(vcpu),0),
   'memory',coalesce(sum(coalesce(memory,vcpu*4096)),0),
   'regions',coalesce((SELECT json_object_agg(region,n) FROM (SELECT region,count(*) AS n FROM live GROUP BY region) r),'{}'::json)) FROM live),
 'boxd', (SELECT json_build_object('hours',coalesce(sum(extract(epoch FROM ended-started))/3600,0)::float8,'created',count(*)) FROM runs),
 'services', (SELECT coalesce(json_agg(x),'[]') FROM (SELECT phase,count(*)::int AS count FROM apps GROUP BY phase) x),
 'agents', (SELECT coalesce(json_agg(x),'[]') FROM (SELECT phase,count(*)::int AS count FROM bots GROUP BY phase) x),
 'top', (SELECT coalesce(json_agg(x),'[]') FROM (SELECT * FROM top ORDER BY count DESC,kind LIMIT 8) x),
 'installs', (SELECT json_build_object('done',count(*) FILTER (WHERE step='Installed'),
   'failed',count(*) FILTER (WHERE step='install failed')) FROM host_events),
 'growth', (SELECT json_agg(growth ORDER BY day) FROM growth),
 'recent', (SELECT coalesce(json_agg(recent ORDER BY at DESC),'[]') FROM recent)
) AS data`)
      return result.rows[0]!.data
    },
  }
}
