import { connect } from "@innkeep/db"
import { agentDriver } from "@innkeep/drivers"
import { z } from "zod"
import { agentKind } from "./agent-access"
import type { Bindings } from "./index"
import { openKey } from "./keys"
import { browser } from "./login"
import { digest } from "./metrics"

const params = z.object({
  machine: z.string(),
  agent: agentKind,
  action: z.enum(["start", "shell", "onboard"]),
  session: z.string().regex(/^[1-6]$/),
})
const secret = z.string().regex(/^[a-f0-9]{64}$/)
/** Spends or saves a ticket that opens one terminal, for one user, once, within 30 seconds. */
async function ticket(env: Bindings, user: string, input: z.infer<typeof params>, token: string, spend: boolean) {
  const db = await connect(env.DB.connectionString)
  try {
    const hosts = db.hosts(user)
    const host = (await hosts.list()).find((h) => h.name === input.machine)
    const agent = host?.agents?.find((a) => a.kind === input.agent)
    if (host?.memory || !host?.remote || agent?.phase !== "Running") return
    const hash = await digest([token, host.id, input.agent, input.action, input.session].join(" "))
    if (!(await hosts.ticket(hash, host.revision, spend))) return
    const key = await db.read(user)
    return key && { user, key, host: host.id, remote: host.remote }
  } finally {
    await db.close()
  }
}

browser.post("/terminal/:machine/:agent/:action/:session", async (c) => {
  const input = params.safeParse(c.req.param())
  const token = secret.safeParse(c.req.header("X-Innkeep-Ticket"))
  if (!input.success || !token.success) return c.body(null, 400)
  return c.body(null, (await ticket(c.env, c.get("userId"), input.data, token.data, false)) ? 204 : 404)
})

browser.get("/terminal/:machine/:agent/:action/:session", async (c) => {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") return c.body(null, 426)
  const input = params.safeParse(c.req.param())
  const [protocol, value] = (c.req.header("Sec-WebSocket-Protocol") ?? "").split(/,\s*/)
  const token = secret.safeParse(value)
  if (!input.success || protocol !== "innkeep.v1" || !token.success) return c.body(null, 400)
  const target = await ticket(c.env, c.get("userId"), input.data, token.data, true)
  if (!target) return c.body(null, 401)
  const { agent, action, session } = input.data
  const socket = await openKey(c.env, target.user, target.key)
    .then((key) => agentDriver(key, target.host, target.remote, agent).socket(action, Number(session)))
    .catch(() => null)
  if (!socket) return c.body(null, 502)
  // Frames pass straight through. Nothing typed or shown is read, logged or stored.
  return new Response(null, {
    status: 101,
    webSocket: socket,
    headers: { "Sec-WebSocket-Protocol": "innkeep.v1" },
  })
})

browser.get("/agent-logs/:machine/:agent", async (c) => {
  const kind = agentKind.safeParse(c.req.param("agent"))
  if (!kind.success) return c.body(null, 404)
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  const { key, host } = await (async () => ({
    key: await db.read(user),
    host: (await db.hosts(user).list()).find((h) => h.name === c.req.param("machine")),
  }))().finally(db.close)
  if (host?.memory || !key || !host?.remote || !host.agents?.some((a) => a.kind === kind.data)) return c.body(null, 404)
  const logs = await agentDriver(await openKey(c.env, user, key), host.id, host.remote, kind.data)
    .logs()
    .catch(() => null)
  return logs ? c.json(logs) : c.body(null, 502)
})
