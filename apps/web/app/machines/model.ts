export const catalog = {
  n8n: {
    title: "n8n",
    icon: "n8n.svg",
    version: "2.50.20",
    memory: 798,
    use: "Automate workflows across your tools.",
  },
  "uptime-kuma": {
    title: "Uptime Kuma",
    icon: "kuma.svg",
    version: "2.5.13",
    memory: 151,
    use: "Check websites and alert on downtime.",
  },
  memos: {
    title: "Memos",
    icon: "memos.webp",
    version: "26.11.3",
    memory: 17,
    use: "Keep a private, searchable notebook.",
  },
}

export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export type Phase =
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
  name: string
  region: string
  vcpu: number
  status?: string
  remote?: string
  revision?: string
  job?: { action: string; service?: string; failed?: boolean }
}
export type Service = {
  locked?: boolean
  url?: string
  machine: string
  kind: Kind
  name: string
  phase: Phase
  version: string
  changed: number
}
export type Workspace = {
  email?: string
  machines: Machine[]
  connected: boolean
  services: Service[]
  activity: { name: string; machine: string; text: string; at: number }[]
}

export function example(now: number): Workspace {
  const services: Service[] = [
    {
      machine: "production",
      kind: "n8n",
      name: "automation",
      phase: "Running",
      version: "2.50.19",
      changed: now - 7200000,
    },
    {
      machine: "production",
      kind: "uptime-kuma",
      name: "uptime-monitor",
      phase: "Running",
      version: "2.5.13",
      changed: now - 86400000,
    },
    {
      machine: "personal",
      kind: "memos",
      name: "notebook",
      phase: "Sleeping",
      version: "26.11.3",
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
    } else if (s.kind === "memos" && s.phase === "Running" && elapsed >= 900000) {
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
  return ["Starting", "Applying", "Rehearsing", "Awaiting approval"].includes(s.phase)
}

export function policy(kind: Kind) {
  return kind === "memos" ? "Sleeps after 15 minutes idle" : "Always awake"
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
  return s.version !== catalog[s.kind].version
}

export function awake(s: Service) {
  return !["Sleeping", "Stopped", "Starting", "Failed"].includes(s.phase)
}

export function machineState(services: Service[]) {
  if (!services.length) return "Empty"
  if (services.some((s) => s.phase === "Failed")) return "Needs attention"
  if (services.some((s) => busy(s) || awake(s))) return "Online"
  return services.some((s) => s.phase === "Sleeping") ? "Sleeping" : "Idle"
}

export const tabs = ["services", "usage", "activity", "settings"] as const
export type Tab = (typeof tabs)[number]
export type Route =
  | { page: "machines" | "activity" | "settings" | "missing" }
  | { page: "machine"; machine: string; tab: Tab; service?: string }

/** /machines, /machines/:machine/:tab and /machines/:machine/services/:service */
export function parseRoute(path: string): Route {
  const [root, machine, section = "services", service, extra] = path.split("/").filter(Boolean)
  if (!machine) {
    if (!root || root === "dashboard") return { page: "machines" }
    return { page: root === "machines" || root === "activity" || root === "settings" ? root : "missing" }
  }
  const tab = tabs.find((t) => t === section)
  if (root !== "machines" || !tab || extra || (service && tab !== "services")) return { page: "missing" }
  return service ? { page: "machine", machine, tab, service } : { page: "machine", machine, tab }
}

export function hostState(machine: Machine, services: Service[]) {
  if (machine.job) return machine.job.failed ? "Needs attention" : "Working"
  if (!machine.status) return machineState(services)
  if (machine.status === "hibernated" || machine.status === "suspended") return "Sleeping"
  if (machine.status === "running") return "Online"
  return machine.status[0]!.toUpperCase() + machine.status.slice(1)
}
