import { projected } from "../../../../packages/shared/memory"
import { catalog, wholeMachine } from "../../../../packages/shared/catalog"
import { agents, type AgentKind } from "../../../../packages/shared/agents"
import type { Agent, Endpoint } from "../../../../packages/shared/agent-state"
export { agents, catalog, wholeMachine }
export type { Agent, AgentKind }
const popular: AgentKind[] = ["codex", "openclaw", "hermes", "opencode", "gemini-cli", "github-copilot-cli", "cline"]
export const agentKinds = [...new Set([...popular, ...(Object.keys(agents) as AgentKind[])])].filter(
  (k) => agents[k].enabled,
)

export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export type Phase =
  | "Offline"
  | "Checking"
  | "Starting"
  | "Running"
  | "Sleeping"
  | "Stopped"
  | "Rehearsing"
  | "Awaiting approval"
  | "Applying"
  | "Restored"
  | "Failed"
// Boxd pairs every vCPU with 4 GiB. See https://docs.boxd.sh/guides/resources.md
export const sizes = [1, 2, 4, 8]
export const regions = ["Frankfurt", "New York"]
export type Machine = {
  memory?: number
  name: string
  region: string
  vcpu: number
  status?: string
  remote?: string
  revision?: string
  agents?: Agent[]
  fingerprints?: string[]
  endpoint?: Endpoint
  job?:
    | undefined
    | {
        action: string
        agent?: AgentKind
        op?: string
        vcpu?: number
        until?: number
        service?: string
        failed?: boolean
        reason?: string
      }
}
export function availableApps(machine: Machine) {
  return kinds.filter((kind) => !machine.memory || !wholeMachine.includes(kind))
}
export type Service = {
  own?: boolean
  locked?: boolean
  url?: string
  free?: string
  published?: boolean
  privateName?: string
  adminUsername?: string
  ownerOnly?: boolean
  customDomains?: boolean
  sites?: boolean
  domains?: { name: string; status: string }[]
  machine: string
  kind: Kind
  name: string
  phase: Phase
  version: string
  changed: number
}
/** Why an app cannot join a machine because one of them needs it alone. */
export function sharing(kind: Kind, machine: Machine, services: Service[]) {
  if (wholeMachine.includes(kind))
    return services.length || machine.agents?.length ? `${catalog[kind].title} needs an empty machine.` : undefined
  const owner = services.find((s) => wholeMachine.includes(s.kind))
  return owner && `${catalog[owner.kind].title} needs this machine to itself.`
}
export type Workspace = {
  email?: string
  machines: Machine[]
  connected: boolean
  services: Service[]
  activity: { name: string; machine: string; text: string; at: number }[]
}

// The feed expires readings after 30 seconds using the server clock.
export function memoryWarning(vcpu: number, services: Service[], used?: number, adding?: Kind) {
  const total = vcpu * 4096
  const expected = adding ? projected(services, used) + (catalog[adding].memory ?? catalog[adding].minimum) : used
  if (expected === undefined || expected <= total * (adding ? 0.8 : 0.85)) return
  return Math.max(0, Math.round(total - expected))
}

export function example(now: number): Workspace {
  const services: Service[] = [
    {
      machine: "production",
      kind: "n8n",
      name: "automation",
      phase: "Running",
      version: catalog.n8n.previous,
      changed: now - 7200000,
    },
    {
      machine: "production",
      kind: "uptime-kuma",
      name: "uptime-monitor",
      phase: "Running",
      version: catalog["uptime-kuma"].version,
      changed: now - 86400000,
    },
    {
      machine: "personal",
      kind: "memos",
      name: "notebook",
      phase: "Sleeping",
      version: catalog.memos.version,
      changed: now - 840000,
    },
  ]
  return {
    connected: true,
    machines: [
      { name: "production", region: "Frankfurt", vcpu: 2 },
      { name: "personal", region: "New York", vcpu: 1 },
      { name: "staging", region: "Frankfurt", vcpu: 1 },
    ],
    services,
    activity: [
      { name: "notebook", machine: "personal", text: "Service went to sleep", at: now - 840000 },
      { name: "automation", machine: "production", text: "Service started", at: now - 7200000 },
      { name: "uptime-monitor", machine: "production", text: "Upgrade completed", at: now - 86400000 },
    ],
  }
}

export function record(
  work: Workspace,
  service: Service,
  text: string,
  at: number,
  remove = false,
): Workspace {
  if (!work.machines.some((m) => m.name === service.machine)) return work
  const rest = work.services.filter((s) => s.name !== service.name)
  const services = remove
    ? rest
    : rest.length === work.services.length
      ? [service, ...rest]
      : work.services.map((s) => (s.name === service.name ? service : s))
  return {
    ...work,
    services,
    activity: [{ name: service.name, machine: service.machine, text, at }, ...work.activity].slice(0, 60),
  }
}

export function advance(work: Workspace, now: number) {
  let next = work
  for (const m of work.machines) {
    if (m.job?.action !== "resize" || !m.job.until || m.job.until > now) continue
    const { job, ...machine } = m
    next = {
      ...next,
      machines: next.machines.map((x) => x === m ? { ...machine, vcpu: job.vcpu! } : x),
      activity: [{ name: m.name, machine: m.name, text: "Machine resized", at: now }, ...next.activity],
    }
  }
  for (const s of work.services) {
    const elapsed = now - s.changed
    if (elapsed < 4000) continue
    let phase: Phase
    let text: string
    if (s.phase === "Starting") {
      phase = "Running"
      text = "Service started"
    } else if (s.phase === "Rehearsing") {
      phase = "Awaiting approval"
      text = "Upgrade rehearsal passed"
    } else if (s.phase === "Awaiting approval" && elapsed >= 86400000) {
      phase = "Running"
      text = "Rehearsal expired"
    } else if (s.phase === "Applying") {
      phase = "Running"
      text = "Upgrade completed"
    } else if (!catalog[s.kind].keepAwake && s.phase === "Running" && elapsed >= 900000) {
      phase = "Sleeping"
      text = "Service went to sleep"
    } else continue
    next = record(
      next,
      { ...s, phase, changed: now, version: s.phase === "Applying" ? catalog[s.kind].version : s.version },
      text,
      now,
    )
  }
  return next
}

export function busy(s: Service) {
  return ["Offline", "Checking", "Starting", "Applying", "Rehearsing", "Awaiting approval"].includes(s.phase)
}

export function policy(kind: Kind) {
  return !catalog[kind].keepAwake ? "Sleeps after 15 minutes idle" : "Always awake"
}

export function changeMachine(work: Workspace, machine: Machine, at: number, remove = false): Workspace {
  const exists = work.machines.some((m) => m.name === machine.name)
  if (
    !work.connected ||
    exists !== remove ||
    !validName(machine.name) ||
    work.services.some((s) => s.machine === machine.name)
  )
    return work
  return {
    ...work,
    machines: remove ? work.machines.filter((m) => m.name !== machine.name) : [machine, ...work.machines],
    activity: [
      { name: machine.name, machine: machine.name, text: remove ? "Machine deleted" : "Machine created", at },
      ...work.activity,
    ].slice(0, 60),
  }
}

export const namePattern = "[a-z0-9][a-z0-9\\-]{0,30}[a-z0-9]"
export function validName(name: string) {
  return /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(name) && name !== "new"
}

export function outdated(s: Service) {
  return !s.own && !!catalog[s.kind].previous && s.version === catalog[s.kind].previous
}

export function awake(s: Service) {
  return !["Offline", "Checking", "Sleeping", "Stopped", "Starting", "Failed"].includes(s.phase)
}

export function machineState(services: Service[]) {
  if (!services.length) return "Empty"
  if (services.some((s) => s.phase === "Failed")) return "Needs attention"
  if (services.some((s) => busy(s) || awake(s))) return "Online"
  return services.some((s) => s.phase === "Sleeping") ? "Sleeping" : "Idle"
}

export const sections = ["logs", "domains", "version", "settings"] as const
export type Section = (typeof sections)[number]
export const agentSections = ["terminal", "connect", "logs", "settings"] as const
export type AgentSection = (typeof agentSections)[number]
export const tabs = ["services", "agents", "usage", "activity", "settings"] as const
export type Tab = (typeof tabs)[number]
export type Route =
  | { page: "machines" | "activity" | "settings" | "missing" }
  | { page: "machine"; machine: string; tab: Tab; service?: string; section?: Section; agent?: AgentKind | "new"; view?: AgentSection }

/** /machines, /machines/:machine/:tab and /machines/:machine/services/:service */
export function parseRoute(path: string): Route {
  const [root, machine, section = "services", service, detail, extra] = path.split("/").filter(Boolean)
  if (!machine) {
    if (!root || root === "dashboard") return { page: "machines" }
    return { page: root === "machines" || root === "activity" || root === "settings" ? root : "missing" }
  }
  const tab = tabs.find((t) => t === section)
  if (root === "machines" && tab === "agents" && service && !extra) {
    const agent = service === "new" ? service : agentKinds.find((k) => k === service)
    const view = agentSections.find((s) => s === (detail ?? "terminal"))
    if (!agent || !view || detail === "terminal" || (agent === "new" && detail)) return { page: "missing" }
    return { page: "machine", machine, tab, agent, view }
  }
  if (root !== "machines" || !tab || extra || (service && tab !== "services")) return { page: "missing" }
  if (detail) {
    const section = sections.find((s) => s !== "logs" && s === detail)
    if (!section || !service || service === "new") return { page: "missing" }
    return { page: "machine", machine, tab, service, section }
  }
  return service ? { page: "machine", machine, tab, service } : { page: "machine", machine, tab }
}

const done = "Completed · "
const upgrade = [
  ["capacity", "Checking for a free machine slot"],
  ["fork", "Copying the machine"],
  ["restrict fork", "Isolating the copy"],
  ["pull on fork", "Downloading the new version on the copy"],
  ["start fork", "Starting the new version on the copy"],
  ["check fork", "Checking the copy"],
] as const
const apply = [
  ["validate live", "Checking the live service"],
  ["stop live", "Stopping the live service"],
  ["save checkpoint", "Saving a checkpoint"],
  ["wait for checkpoint", "Verifying the checkpoint"],
  ["pull on live", "Downloading the new version"],
  ["start live", "Starting the new version"],
  ["check live", "Checking the new version"],
  ["remove fork", "Removing the copy"],
] as const
const finish = ["sleep policy", "Setting the sleep policy"] as const
const steps: Record<string, readonly (readonly [string, string])[]> = {
  resize: [
    ["resize", "Changing the machine size"],
    ["wait for reboot", "Waiting for the machine to restart"],
    ["services", "Checking services"],
  ],
  create: [
    ["allocate", "Reserving a machine"],
    ["secure", "Starting it and closing public access"],
    ["collector", "Installing the metrics agent"],
    ["wait for sample", "Waiting for the first reading"],
    ["retain", "Keeping the machine"],
    ["idle", "Setting the sleep policy"],
  ],
  install: [["launch", "Sending the app to the machine"], ["health", "Downloading and starting the app"], finish],
  start: [["start", "Starting the app"], ["health", "Waiting for the app to answer"], finish],
  restart: [["restart", "Restarting the app"], ["health", "Waiting for the app to answer"], finish],
  stop: [["stop", "Stopping the app"], finish],
  remove: [["remove", "Removing the app and its data"], finish],
  publish: [
    ["address", "Setting the public address"],
    ["health", "Waiting for the app to answer"],
    ["publish", "Opening it to visitors"],
  ],
  bind: [["domain", "Checking DNS and the certificate"]],
  check: [["domain", "Checking DNS and the certificate"]],
  unbind: [["domain", "Disconnecting the domain"]],
  delete: [["delete empty host", "Deleting the machine"], ["forget metrics", "Clearing its metrics"]],
}
const control = (text: string) => [["agent control", text], ["sleep policy", "Setting the sleep policy"]] as const
const awaited = (text: string) => [["agent control", text], ["wait for agent", "Waiting for it to answer"], finish] as const
const build = [
  ["agent build", "Sending the agent to the machine"],
  ["wait for agent", "Building and starting it"],
  finish,
] as const
const agentSteps: Record<string, readonly (readonly [string, string])[]> = {
  install: build,
  update: build,
  start: awaited("Starting the container"),
  restart: awaited("Restarting the container"),
  stop: control("Stopping the container"),
  remove: control("Removing the agent and its data"),
  finish: [["finish", "Saving"]],
  keys: [["agent keys", "Updating SSH access"]],
}
const agentTitles: Record<string, string> = { update: "Updating", finish: "Finishing setup for", keys: "Updating SSH keys for" }
/** What a job is about: an app, an agent or the machine itself. */
export function subject(machine: Machine) {
  const { job } = machine
  return (job?.agent && agents[job.agent].title) ?? job?.service ?? machine.name
}
const titles: Record<string, string> = {
  resize: "Resizing",
  create: "Creating",
  install: "Installing",
  start: "Starting",
  restart: "Restarting",
  stop: "Stopping",
  remove: "Removing",
  delete: "Deleting",
  publish: "Publishing",
  bind: "Adding a domain to",
  check: "Checking a domain for",
  unbind: "Removing a domain from",
  rehearse: "Testing the upgrade for",
}

/** Position of a machine's current job, read from the steps recorded since the last outcome. */
export function progress(machine: Machine, services: Service[], activity: Workspace["activity"]) {
  const { job } = machine
  if (!job) return
  const applying = services.some((s) => s.name === job.service && s.phase === "Applying")
  const allSteps =
    job.action === "rehearse"
      ? applying
        ? apply
        : upgrade
      : ((job.op ? agentSteps[job.op] : steps[job.action]) ?? [])
  const plan = machine.memory ? allSteps.filter(([name]) => name !== "sleep policy") : allSteps
  const events = activity.filter((e) => e.machine === machine.name)
  const end = events.findIndex((e) => !e.text.startsWith(done))
  const recent = (end < 0 ? events : events.slice(0, end)).map((e) => e.text.slice(done.length))
  const current = Math.min(plan.filter(([name]) => recent.includes(name)).length, plan.length - 1)
  return {
    title:
      machine.memory && job.action === "delete"
        ? "Disconnecting " + machine.name
        : `${(job.op && agentTitles[job.op]) ?? titles[job.op ?? job.action] ?? "Working on"} ${subject(machine)}`,
    text:
      machine.memory && job.action === "delete"
        ? "Removing the connector"
        : (plan[current]?.[1] ?? "Working"),
    current,
    total: plan.length,
  }
}

/** Outcomes without the individual steps that led to them. */
export function outcomes(activity: Workspace["activity"]) {
  return activity
    .filter((e) => !e.text.startsWith(done))
    .map((e) => ({ ...e, text: e.text[0]!.toUpperCase() + e.text.slice(1) }))
}

export function hostState(machine: Machine, services: Service[]) {
  if (machine.job) return machine.job.failed ? "Needs attention" : "Working"
  if (machine.memory && !machine.status) return "Checking"
  if (!machine.status) return machineState(services)
  if (machine.status === "hibernated" || machine.status === "suspended") return "Sleeping"
  if (machine.status === "missing") return "Deleted on Boxd"
  if (machine.status === "running") return "Online"
  return machine.status[0]!.toUpperCase() + machine.status.slice(1)
}
