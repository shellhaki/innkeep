import { machineKey, slots } from "./machine"
import { enabled } from "./tunnel"
import { agentInput, reserveAgent } from "./agent-access"
import "./terminal"
import { plainEmail, reserved } from "../../../packages/shared/names"
import { projected } from "../../../packages/shared/memory"
import { custom, primary } from "./domains"
import { digest } from "./metrics"
import { openKey } from "./keys"
import { catalog, facts, failures, listMachines, serviceDriver } from "@innkeep/drivers"
import { connect, type Host, type App } from "@innkeep/db"
import { z } from "zod"
import type { Bindings } from "./index"
import { browser } from "./login"
import { serviceKind } from "./catalog"

const name = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/)
  .refine((x) => x !== "new")
const target = { machine: name, revision: z.uuid() }
export const command = z.discriminatedUnion("action", [
  agentInput,
  z.strictObject({
    action: z.literal("create"),
    name,
    vcpu: z.literal([1, 2, 4, 8]),
    region: z.enum(["Frankfurt", "New York"]),
  }),
  z.strictObject({ ...target, action: z.literal("resize"), vcpu: z.literal([1, 2, 4, 8]) }),
  z.strictObject({
    ...target,
    action: z.literal("install"),
    service: name.refine((x) => !reserved(x)),
    kind: serviceKind,
  }),
  z.strictObject({
    ...target,
    action: z.enum(["start", "stop", "restart", "rehearse", "apply"]),
    service: name,
  }),
  z.strictObject({ ...target, action: z.literal("delete"), confirm: name }),
  z.strictObject({ ...target, action: z.literal("remove"), service: name, confirm: name }),
  z.strictObject({ ...target, action: z.literal("retry") }),
  z.strictObject({ ...target, action: z.enum(["bind", "unbind", "check"]), service: name, domain: custom }),
])
export type Operation = { watch?: string; user: string; id: string; revision: string }

function freeAddress(kind: App["kind"]) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
  let suffix = ""
  while (suffix.length < 6) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!
    // Accept eight complete sets of the 31 symbols to avoid modulo bias.
    if (byte < 248) suffix += alphabet[byte % alphabet.length]
  }
  return catalog[kind].label + "-" + suffix + ".innkeep.tech"
}

export function reserve(h: Host, input: Exclude<z.infer<typeof command>, { action: "create" }>) {
  if (input.action === "agent") return false
  if (
    h.memory &&
    (["resize", "rehearse", "apply"].includes(input.action) ||
      (input.action === "install" && catalog[input.kind].wholeMachine))
  )
    return false
  if (input.machine !== h.name || h.revision !== input.revision) return false
  const { action } = input
  // A failed resize never blocks the repair, such as restarting an app that did not recover.
  if (action !== "retry" && h.job?.failed && h.job.action === "resize") h.job = null
  if (action === "retry") {
    if (!h.job || (h.job.action === "rehearse" && h.job.failed)) return false
    if (!h.job.failed) return true
    delete h.job.failed
    delete h.job.reason
  } else if (
    h.job?.failed &&
    h.job.action === "create" &&
    action === "delete" &&
    !h.services.length &&
    input.confirm === h.name
  ) {
    h.job = { action }
  } else if (
    h.job?.failed &&
    h.job.action === "install" &&
    action === "remove" &&
    input.service === h.job.service &&
    input.confirm === input.service
  ) {
    h.job = { action, service: input.service }
  } else if (h.job || !h.remote || action === "apply") return false
  else if (action === "resize") {
    if (input.vcpu === h.vcpu || h.services.some((s) => catalog[s.kind].minimum > input.vcpu * 4096))
      return false
    h.job = { action, vcpu: input.vcpu }
  } else if (action === "delete") {
    if (h.agents?.length || h.services.length || input.confirm !== h.name) return false
    h.job = { action }
  } else {
    const service = input.service
    const current = h.services.find((s) => s.name === service)
    if (action === "install") {
      if (current || reserved(service) || catalog[input.kind].minimum > (h.memory ?? h.vcpu * 4096))
        return false
      // An app that controls Docker could read or delete everything else on its machine.
      if (
        catalog[input.kind].wholeMachine
          ? h.services.length || h.agents?.length
          : h.services.some((s) => catalog[s.kind].wholeMachine)
      )
        return false
      const used = new Set(h.services.map((s) => s.slot))
      let slot = 1
      while (used.has(slot)) slot++
      if (slot > 9999) return false
      h.services.push({
        name: service,
        free: freeAddress(input.kind),
        kind: input.kind,
        slot,
        phase: "Starting",
        version: catalog[input.kind].version,
        changed: Date.now(),
      })
    } else {
      if (!current) return false
      if ("domain" in input) {
        if (
          catalog[current.kind].access === "owner" ||
          !current.published ||
          !["Running", "Restored"].includes(current.phase)
        )
          return false
        const domains = (current.domains ??= [])
        if (action === "bind") {
          if (domains.length >= 10 || domains.some((d) => d.name === input.domain)) return false
          domains.push({ name: input.domain, status: "waiting for DNS" })
        } else if (!domains.some((d) => d.name === input.domain)) return false
      }
      if (action === "remove" && input.confirm !== service) return false
      if (action === "rehearse") {
        // The test copies the whole machine and a failed upgrade rolls it back. Agents would run twice, then lose work.
        if (
          h.agents?.length ||
          !["Running", "Restored"].includes(current.phase) ||
          !catalog[current.kind].previousImage ||
          current.version !== catalog[current.kind].previous
        )
          return false
        current.phase = "Rehearsing"
      }
      if (action === "start" && current.phase !== "Stopped") return false
      if (action === "restart" && !["Running", "Restored"].includes(current.phase)) return false
    }
    h.job = { action, service, ...("domain" in input ? { domain: input.domain } : {}) }
  }
  h.revision = crypto.randomUUID()
  return true
}

export async function fits(env: Bindings, h: Host, vcpu: number) {
  const sample = await env.METRICS.getByName(h.remote!)
    .fetch("https://metrics/memory")
    .then((r) => r.json<{ memoryBytes: number } | null>())
    .catch(() => null)
  return projected(h.services, sample ? sample.memoryBytes / 1048576 : undefined) <= vcpu * 4096
}

// Older workspaces allowed names like db. Keep the public name and storage,
// but use a slot alias from the namespace reserved for Docker projects.
export function privateName(s: App) {
  return reserved(s.name) ? "ikapp" + s.slot : s.name
}

function visible(s: App, machine: string) {
  const { slot, url, domains, admin, ...app } = s
  return {
    ...app,
    ...(reserved(s.name) ? { privateName: privateName(s) } : {}),
    adminUsername: admin ?? catalog[s.kind].admin?.username,
    ownerOnly: catalog[s.kind].access === "owner",
    ...(catalog[s.kind].sites ? { sites: true } : {}),
    machine,
    domains: domains?.map(({ name, status }) => ({ name, status })),
    ...(s.free && url && ["Running", "Restored"].includes(s.phase) ? { url: "https://" + primary(s) } : {}),
  }
}
type Hosts = ReturnType<Awaited<ReturnType<typeof connect>>["hosts"]>

/** A job whose workflow died without recording a result would otherwise stay locked forever. */
async function settled(env: Bindings, hosts: Hosts) {
  const list = await hosts.list()
  let changed = false
  await Promise.all(
    list
      .filter((h) => h.job && !h.job.failed)
      .map(async (h) => {
        // An unknown instance may still be on its way, so only a confirmed end counts.
        const status = await env.HOSTS.get(h.revision)
          .then((job) => job.status())
          .catch(() => null)
        if (!status || !["errored", "terminated"].includes(status.status)) return
        if (await hosts.fail(h.id, h.revision, failures.interrupted)) changed = true
      }),
  )
  return changed ? hosts.list() : list
}

browser.post("/connect", async (c) => {
  if (!enabled(c.env)) return c.body(null, 503)
  const input = z.strictObject({ name }).safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const id = crypto.randomUUID()
  const code =
    id.replaceAll("-", "") +
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, "0")).join("")
  const db = await connect(c.env.DB.connectionString)
  try {
    if (!(await db.connectors.issue(c.get("userId"), id, input.data.name, await digest(code))))
      return c.body(null, 409)
    return c.json({ code })
  } finally {
    await db.close()
  }
})

browser.get("/workspace", async (c) => {
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  try {
    const connected = !!(await db.read(user))
    const hosts = await settled(c.env, db.hosts(user))
    return c.json({
      connected,
      email: c.get("email"),
      machines: hosts.map(({ name, region, vcpu, revision, job, remote, agents, access, memory }) => ({
        ...(memory ? { memory } : {}),
        agents,
        fingerprints: access?.keys.map((k) => k.fingerprint),
        endpoint: access?.endpoint,
        name,
        region,
        vcpu,
        revision,
        job,
        remote,
      })),
      services: hosts.flatMap((h) =>
        h.services.map((s) => ({
          ...visible(s, h.name),
          customDomains: catalog[s.kind].access !== "owner" && !!(c.env.CF_API_TOKEN && c.env.CF_ZONE_ID),
        })),
      ),
      activity: await db.hosts(user).events(),
    })
  } finally {
    await db.close()
  }
})

browser.get("/inventory", async (c) => {
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  try {
    const hosts = await db.hosts(user).list()
    const states: Record<string, string> = {}
    const boxd = hosts.filter((h) => !h.memory && h.remote)
    const key = boxd.length && (await db.read(user))
    if (key) {
      const machines = await listMachines(await openKey(c.env, user, key)).catch(() => null)
      if (!machines && boxd.length === hosts.length) return c.body(null, 502)
      for (const h of boxd)
        states[h.remote!] = machines
          ? (machines.find((m) => m.id === h.remote)?.status ?? "missing")
          : "unknown"
    }
    await Promise.all(
      hosts
        .filter((h) => h.memory && h.remote)
        .map(async (h) => {
          const key = await machineKey(db, c.env, user, h)
          states[h.remote!] = key && (await facts(h.id, key).catch(() => null)) ? "running" : "offline"
        }),
    )
    return c.json(states)
  } finally {
    await db.close()
  }
})

browser.get("/logs/:machine/:service/:source", async (c) => {
  const source = z.enum(["install", "runtime"]).safeParse(c.req.param("source"))
  if (!source.success) return c.body(null, 404)
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  const { key, host } = await (async () => {
    const host = (await db.hosts(user).list()).find((h) => h.name === c.req.param("machine"))
    return { host, key: host && (await machineKey(db, c.env, user, host)) }
  })().finally(db.close)
  const app = host?.services.find((s) => s.name === c.req.param("service"))
  if (!key || !host?.remote || !app) return c.body(null, 404)
  const driver = serviceDriver(key, host.id, app.kind, [], slots(host))
  const logs = await driver.logs(host.remote, app.slot, source.data).catch(() => null)
  return logs ? c.json(logs) : c.body(null, 502)
})

browser.post("/workspace", async (c) => {
  const parsed = command.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.body(null, 400)
  const input = parsed.data
  if ("domain" in input && !(c.env.CF_API_TOKEN && c.env.CF_ZONE_ID)) return c.body(null, 503)
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  let h: Host | undefined
  try {
    const hosts = db.hosts(user)
    if (input.action === "create") {
      h = await hosts.create(input)
      if (!h) return c.body(null, 409)
    } else {
      h = (await settled(c.env, hosts)).find((m) => m.name === input.machine)
      if (!h) return c.body(null, 404)
      if (h.memory && ["apply", "resize", "agent", "rehearse"].includes(input.action))
        return c.body(null, 409)
      if (h.memory && input.action === "install") {
        const key = await machineKey(db, c.env, user, h)
        const info = key && (await facts(h.id, key).catch(() => null))
        if (!info) return c.body(null, 503)
        h.memory = info.memory
        h.vcpu = info.vcpu
      }
      if (input.action === "apply") {
        const s = h.services.find((app) => app.name === input.service)
        if (
          h.revision !== input.revision ||
          h.job?.action !== "rehearse" ||
          h.job.service !== input.service ||
          s?.phase !== "Awaiting approval" ||
          !catalog[s.kind].previousImage ||
          Date.now() >= s.changed + 86400000
        )
          return c.body(null, 409)
        const job = await c.env.HOSTS.get(h.revision)
        await job.sendEvent({ type: "confirm", payload: { revision: h.revision } })
        return c.body(null, 202)
      }
      if (!(input.action === "agent" ? await reserveAgent(h, input) : reserve(h, input)))
        return c.body(null, 409)
      if (h.job?.action === "resize" && h.job.vcpu! < h.vcpu && !(await fits(c.env, h, h.job.vcpu!)))
        return c.body(null, 422)
      if (input.action === "install" && catalog[input.kind].admin?.email && plainEmail.test(c.get("email")))
        h.services.find((s) => s.name === input.service)!.admin = c.get("email")
      // A failed trigger rolls back the entire statement, including the revision.
      for (let attempt = 0; h.revision !== input.revision; attempt++) {
        try {
          if (!(await hosts.write(h, input.revision))) return c.body(null, 409)
          break
        } catch (error) {
          if (
            input.action !== "install" ||
            attempt >= 4 ||
            !(error instanceof Error) ||
            !("constraint" in error) ||
            error.constraint !== "addresses_pkey"
          )
            throw error
          h.services.at(-1)!.free = freeAddress(input.kind)
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505") return c.body(null, 409)
    throw error
  } finally {
    await db.close()
  }
  const { id, revision } = h
  try {
    await c.env.HOSTS.create({ id: revision, params: { user, id, revision } })
  } catch {
    const existing = await c.env.HOSTS.get(revision)
      .then((x) => x.status())
      .catch(() => null)
    if (!existing || ["errored", "terminated"].includes(existing.status)) {
      const failed = await connect(c.env.DB.connectionString)
      await failed.hosts(user).fail(id, revision, failures.interrupted).finally(failed.close)
      return c.body(null, 503)
    }
  }
  return c.body(null, 202)
})

browser.post("/metrics/:machine/ticket", async (c) => {
  const machine = c.req.param("machine")
  const db = await connect(c.env.DB.connectionString)
  const hosts = await db.hosts(c.get("userId")).list().finally(db.close)
  if (!hosts.some((h) => h.remote === machine)) return c.body(null, 404)
  return c.env.METRICS.getByName(machine).fetch("https://metrics/ticket", {
    method: "POST",
    headers: { "X-Innkeep-Ticket": c.req.header("X-Innkeep-Ticket") ?? "" },
  })
})

browser.post("/credentials", async (c) => {
  c.header("Cache-Control", "no-store")
  if (c.req.header("Origin") !== "https://innkeep.tech") return c.body(null, 403)
  const input = z
    .strictObject({ machine: name, service: name })
    .safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  try {
    const host = (await db.hosts(user).list()).find((h) => h.name === input.data.machine)
    const app = host?.services.find((s) => s.name === input.data.service)
    if (!host?.remote || !app || !catalog[app.kind].admin) return c.body(null, 404)
    if (host.job || !["Running", "Restored"].includes(app.phase)) return c.body(null, 409)
    const key = await machineKey(db, c.env, user, host)
    if (!key) return c.body(null, 404)
    const driver = serviceDriver(key, host.id, app.kind, [], slots(host))
    const password = await driver.password(host.remote, app.slot)
    return password ? c.json({ password }) : c.body(null, 409)
  } catch {
    return c.body(null, 502)
  } finally {
    await db.close()
  }
})

browser.post("/open", async (c) => {
  const input = z
    .strictObject({ machine: name, service: name, ticket: z.uuid() })
    .safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.body(null, 400)
  const user = c.get("userId")
  const db = await connect(c.env.DB.connectionString)
  try {
    const h = (await db.hosts(user).list()).find((x) => x.name === input.data.machine)
    const s = h?.services.find((x) => x.name === input.data.service)
    if (
      !s?.free ||
      !s.url ||
      s.published ||
      !(await db.addresses.issue(user, s.free, await digest(input.data.ticket)))
    )
      return c.body(null, 404)
    return c.body(null, 204)
  } finally {
    await db.close()
  }
})
export { browser }