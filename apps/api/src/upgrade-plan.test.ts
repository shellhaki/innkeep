import { expect, it, vi } from "vitest"
import { upgradePlan, upgradeTasks } from "./upgrade-plan"

const steps = [
  "capacity", "fork", "restrict fork", "pull on fork", "start fork", "check fork", "validate live", "stop live",
  "save checkpoint", "wait for checkpoint", "pull on live", "start live", "check live", "remove fork",
]

async function scenario(failure = "", approve = true, transient = "") {
  const calls: string[] = []
  const states: string[] = []
  let data = "original"
  let saved = ""
  let paused = false
  let fork = false
  let retries = 0
  const driver = {
    capacity: vi.fn(),
    async fork() { paused = true; fork = true; paused = false },
    async resume() { paused = false },
    prepare: vi.fn(), download: vi.fn(), start: vi.fn(), verify: vi.fn(),
    validate: vi.fn(), stop: vi.fn(), restart: vi.fn(), verifyRecovery: vi.fn(),
    async save() { saved = data },
    checkpointReady: vi.fn(),
    async restore() { data = saved },
    async destroy() { fork = false },
  }
  await upgradePlan(async name => {
    const action = upgradeTasks[name]
    calls.push(name)
    if (name === "start live") data = "changed"
    if (name === failure) throw new Error("permanent")
    if (name === transient) {
      await action(driver, "compose")
      retries++
    }
    await action(driver, "compose")
  }, async state => { states.push(state) }, async () => approve)
  return { calls, data, paused, fork, states, retries }
}

it.each(steps)("replays %s with a single final outcome", async step => {
  const run = await scenario("", true, step)
  expect(run.calls).toEqual(steps)
  expect(run.retries).toBe(1)
  expect(run.states).toEqual(["awaiting_confirmation", "applying", "succeeded"])
  expect(run.fork).toBe(false)
})

it("expires without applying to live", async () => {
  const run = await scenario("", false)
  expect(run.calls).not.toContain("stop live")
  expect(run.states).toEqual(["awaiting_confirmation", "expired"])
  expect(run.fork).toBe(false)
})

it.each(["fork", "restrict fork", "check fork", "validate live"])("aborts safely at %s", async step => {
  const run = await scenario(step)
  expect(run.calls).not.toContain("stop live")
  expect(run.fork).toBe(false)
  expect(run.states.at(-1)).toBe("failed")
})

it("restarts without restoring an incomplete checkpoint", async () => {
  const run = await scenario("wait for checkpoint")
  expect(run.calls).not.toContain("restore checkpoint")
  expect(run.calls).toContain("restart old version")
})

it.each(["pull on live", "start live", "check live"])("restores the saved data after %s fails", async step => {
  const run = await scenario(step)
  expect(run.calls.slice(-4)).toEqual(["restore checkpoint", "restart old version", "check recovery", "remove fork"])
  expect(run.data).toBe("original")
  expect(run.states.at(-1)).toBe("rolled_back")
})

it("keeps a failed cleanup visible and prevents another upgrade", async () => {
  const run = await scenario("remove fork")
  expect(run.states.at(-1)).toBe("recovery_required")
  expect(run.fork).toBe(true)
})

it("stops before a fork when the account is full", async () => {
  const run = await scenario("capacity")
  expect(run.calls).toEqual(["capacity", "remove fork"])
  expect(run.paused).toBe(false)
})
