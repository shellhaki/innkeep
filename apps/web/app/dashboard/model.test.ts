import { describe, expect, it } from "vitest"
import { advance, busy, catalog, example, record, type Phase } from "./model"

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
