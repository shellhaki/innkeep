import { describe, expect, it } from "vitest"
import { availableApps, outdated, memoryWarning, changeMachine, hostState, machineState, outcomes, progress, parseRoute, advance, busy, catalog, example, record, type Phase } from "./model"

function atPhase(phase: Phase) {
  const work = example(0)
  return record(work, { ...work.services[0]!, phase, changed: 0 }, phase, 0)
}

describe("Dashboard sandbox", () => {
  it("keeps a rehearsed version separate until explicitly applied", () => {
    const pending = atPhase("Rehearsing")
    expect(advance(pending, 3999)).toBe(pending)
    const ready = advance(pending, 4000)
    expect(ready.services[0]).toMatchObject({ phase: "Awaiting approval", version: "2.50.19" })
    expect(busy(ready.services[0]!)).toBe(true)
    expect(advance(ready, 4000 + 86400000).services[0]).toMatchObject({
      phase: "Running",
      version: "2.50.19",
    })
    expect(advance(atPhase("Applying"), 4000).services[0]?.version).toBe(catalog.n8n.version)
  })
  it("never wakes a sleeping machine or promotes a rolled-back release", () => {
    const work = atPhase("Restored")
    expect(advance(work, 90000000)).toBe(work)
    expect(work.services[2]?.phase).toBe("Sleeping")
    expect(work.services[0]?.version).toBe("2.50.19")
  })
  it("provisions new services and hibernates idle notes only", () => {
    const work = example(0)
    const service = { ...work.services[2]!, phase: "Starting" as const, changed: 0 }
    const running = advance(record(work, service, "starting", 0), 4000)
    expect(running.services.filter((s) => s.phase === "Running")).toHaveLength(3)
    expect(advance(running, 904000).services.map((s) => s.phase)).toEqual(["Running", "Running", "Sleeping"])
  })
  it("keeps an activity record when removing the last service", () => {
    const work = example(0)
    const cleared = work.services.reduce((state, s) => record(state, s, "Deleted", 1, true), work)
    expect(cleared.services).toEqual([])
    expect(cleared.activity).toHaveLength(6)
    expect(work.services).toHaveLength(3)
  })
})

it("keeps machines independent of service creation and deletion", () => {
  const work = example(0)
  const machine = { name: "dev", region: "Frankfurt", vcpu: 2 }
  expect(record(work, { ...work.services[0]!, machine: "missing" }, "Created", 1)).toBe(work)
  const created = changeMachine(work, machine, 1)
  expect(created.machines[0]).toEqual(machine)
  expect(changeMachine(created, machine, 2)).toBe(created)
  expect(changeMachine(created, work.machines[0]!, 2, true)).toBe(created)
  const remaining = record(created, work.services[0]!, "Deleted", 3, true)
  expect(remaining.machines).toEqual(created.machines)
  expect(remaining.services[0]?.machine).toBe("production")
  expect(changeMachine(remaining, machine, 4, true).machines).toEqual(work.machines)
})

it("opens services inside a machine and rejects unknown paths", () => {
  expect(parseRoute("/dashboard")).toEqual({ page: "machines" })
  expect(parseRoute("/machines/")).toEqual({ page: "machines" })
  expect(parseRoute("/machines/dev")).toEqual({ page: "machine", machine: "dev", tab: "services" })
  expect(parseRoute("/machines/dev/services/n8n")).toEqual({
    page: "machine",
    machine: "dev",
    tab: "services",
    service: "n8n",
  })
  expect(parseRoute("/machines/dev/usage/n8n").page).toBe("missing")
  expect(parseRoute("/machines/dev/other").page).toBe("missing")
  expect(parseRoute("/elsewhere").page).toBe("missing")
})

it("reports a machine by the state of its services", () => {
  const { services } = example(0)
  expect(machineState([])).toBe("Empty")
  expect(machineState(services)).toBe("Online")
  expect(machineState([services[2]!])).toBe("Sleeping")
  expect(machineState([{ ...services[2]!, phase: "Stopped" }])).toBe("Idle")
  expect(machineState([services[0]!, { ...services[1]!, phase: "Failed" }])).toBe("Needs attention")
})

it("leaves a stopped service stopped and attributes activity to its machine", () => {
  const work = atPhase("Stopped")
  expect(advance(work, 90000000).services[0]?.phase).toBe("Stopped")
  expect(work.activity[0]).toMatchObject({ name: "automation", machine: "production" })
})

describe("Machine jobs", () => {
  const machine = { name: "web", region: "Frankfurt", vcpu: 1, job: { action: "create" } }
  const event = (text: string) => ({ name: "web", machine: "web", text, at: 0 })

  it("counts only the steps recorded since the last outcome", () => {
    expect(progress(machine, [], [])).toMatchObject({ current: 0, total: 6 })
    const retried = [
      event("Completed · allocate"),
      event("create failed"),
      event("Completed · secure"),
      event("Completed · allocate"),
    ]
    expect(progress(machine, [], retried)).toMatchObject({ current: 1, title: "Creating web" })
    expect(progress({ ...machine, name: "other" }, [], retried)?.current).toBe(0)
    expect(outcomes(retried).map((e) => e.text)).toEqual(["Create failed"])
  })

  it("names a machine deleted outside Innkeep", () => {
    expect(hostState({ name: "web", region: "Frankfurt", vcpu: 1, status: "missing" }, [])).toBe("Deleted on Boxd")
  })
})

it("routes service tabs and rejects extra segments", () => {
  const base = "/machines/dev/services/notes/"
  for (const section of ["domains", "version", "settings"])
    expect(parseRoute(base + section)).toMatchObject({ service: "notes", section })
  for (const path of [base + "other", base + "version/a", "/machines/dev/services/new/settings"])
    expect(parseRoute(path).page).toBe("missing")
})

it("warns only above the install and live memory thresholds", () => {
  const { services } = example(0)
  const boundary = 4096 * 0.8 - 512 - catalog.n8n.memory
  expect(memoryWarning(1, services, boundary, "n8n")).toBeUndefined()
  expect(memoryWarning(1, services, boundary + 1, "n8n")).toBe(818)
  expect(memoryWarning(1, services, 4096 * 0.85)).toBeUndefined()
  expect(memoryWarning(1, services, 4096 * 0.85 + 1)).toBe(613)
  expect(memoryWarning(1, services)).toBeUndefined()
  const apps = Array.from({ length: 4 }, () => services[0]!)
  expect(memoryWarning(1, apps, undefined, "n8n")).toBe(0)
  expect(memoryWarning(1, apps, 0, "n8n")).toBeUndefined()
  expect(memoryWarning(1, apps.map(s => ({ ...s, phase: "Stopped" })), undefined, "n8n")).toBeUndefined()
})

it("opens agents inside a machine and describes their jobs", () => {
  const at = (path: string) => parseRoute("/machines/dev/agents" + path)
  expect(at("")).toEqual({ page: "machine", machine: "dev", tab: "agents" })
  expect(at("/new")).toMatchObject({ agent: "new" })
  expect(at("/codex")).toMatchObject({ agent: "codex", view: "terminal" })
  expect(at("/codex/connect")).toMatchObject({ view: "connect" })
  for (const path of ["/unknown", "/codex/root", "/codex/connect/x", "/new/logs"]) expect(at(path)).toEqual({ page: "missing" })
  const machine = { name: "dev", region: "Frankfurt", vcpu: 2, job: { action: "agent", agent: "codex" as const, op: "install" } }
  expect(progress(machine, [], [])).toMatchObject({ title: "Installing Codex", current: 0, total: 3 })
})

it("keeps server capabilities separate from Boxd and never infers online from saved apps", () => {
  const work = example(0)
  const machine = { ...work.machines[0]!, memory: 3000 }
  expect(availableApps(machine)).not.toContain("dokploy")
  expect(availableApps(machine)).not.toContain("coolify")
  expect(availableApps(machine)).toContain("memos")
  expect(availableApps(work.machines[0]!)).toContain("dokploy")
  expect(hostState(machine, work.services)).toBe("Checking")
  expect(hostState({ ...machine, status: "offline" }, work.services)).toBe("Offline")
  expect(outdated({ ...work.services[0]!, own: true })).toBe(false)
  expect(progress({ ...machine, job: { action: "delete" } }, [], [])?.title).toContain("Disconnecting")
  expect(progress({ ...machine, job: { action: "install" } }, [], [])?.total).toBe(2)
})
