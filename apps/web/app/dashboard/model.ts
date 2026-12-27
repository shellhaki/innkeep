export const catalog = {
  n8n: {
    title: "n8n",
    icon: "n8n.svg",
    version: "2.50.20",
    memory: 798,
    use: "Automate workflows across your tools.",
    region: "Amsterdam",
  },
  "uptime-kuma": {
    title: "Uptime Kuma",
    icon: "kuma.svg",
    version: "2.5.13",
    memory: 151,
    use: "Check websites and alert on downtime.",
    region: "Frankfurt",
  },
  memos: {
    title: "Memos",
    icon: "memos.webp",
    version: "26.11.3",
    memory: 17,
    use: "Keep a private, searchable notebook.",
    region: "Amsterdam",
  },
}

export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export type Phase =
  | "Starting"
  | "Running"
  | "Sleeping"
  | "Rehearsing"
  | "Awaiting approval"
  | "Applying"
  | "Restored"
  | "Failed"
export type Service = { kind: Kind; name: string; phase: Phase; version: string; changed: number }
export type Workspace = {
  connected: boolean
  services: Service[]
  activity: { name: string; text: string; at: number }[]
}

export function example(now: number): Workspace {
  const services: Service[] = [
    { kind: "n8n", name: "automation", phase: "Running", version: "2.50.19", changed: now - 7200000 },
    {
      kind: "uptime-kuma",
      name: "uptime-monitor",
      phase: "Running",
      version: "2.5.13",
      changed: now - 86400000,
    },
    { kind: "memos", name: "notebook", phase: "Sleeping", version: "26.11.3", changed: now - 840000 },
  ]
  return {
    connected: true,
    services,
    activity: [
      { name: "notebook", text: "Machine went to sleep", at: now - 840000 },
      { name: "automation", text: "Service started", at: now - 7200000 },
      { name: "uptime-monitor", text: "Upgrade completed", at: now - 86400000 },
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
  const rest = work.services.filter((s) => s.name !== service.name)
  const services = remove
    ? rest
    : rest.length === work.services.length
      ? [service, ...rest]
      : work.services.map((s) => (s.name === service.name ? service : s))
  return { ...work, services, activity: [{ name: service.name, text, at }, ...work.activity].slice(0, 60) }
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
      text = "Machine went to sleep"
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
