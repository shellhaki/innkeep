import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { proveLifecycle } from "./proof"

type Options = { name: string; labels: { innkeep: string }; isolated: boolean; deleteAfter: number }

function fakeBoxd() {
  const org = { id: "test" }
  const data = new Map<string, string>()
  const machines = new Map<string, ReturnType<typeof machine>>()
  let snapshot = ""

  function machine(options: Options) {
    const id = crypto.randomUUID()
    const item = { ...options, id, org, networking: { isolated: options.isolated } }
    machines.set(id, item)
    return item
  }

  return {
    orgs: {
      getMachineLimit: vi.fn(async () => ({ orgId: org.id, vmCount: machines.size, maxVms: 2 })),
    },
    machines: {
      list: vi.fn(async () => Object.assign([...machines.values()], { unavailable: [] as string[], elsewhere: [] })),
      create: vi.fn(async (options: Options) => machine(options)),
      fork: vi.fn(async (id: string, options: Options) => {
        const copy = machine(options)
        data.set(copy.id, data.get(id) ?? "")
        return copy
      }),
      waitUntilReady: vi.fn(async (id: string) => machines.get(id)),
      exec: vi.fn(async (id: string, { command }: { command: string | string[] }) => {
        if (command === "echo original > /tmp/innkeep-proof") data.set(id, "original")
        if (command === "echo changed > /tmp/innkeep-proof") data.set(id, "changed")
        return { success: true, stdout: data.get(id) ?? "" }
      }),
      checkpoints: {
        create: vi.fn(async (id: string) => { snapshot = data.get(id) ?? "" }),
        list: vi.fn(async () => [{ name: "before-change", status: "ready", available: true }]),
        restore: vi.fn(async (id: string) => { data.set(id, snapshot) }),
      },
      delete: vi.fn(async (id: string) => { machines.delete(id) }),
    },
  }
}

let client: ReturnType<typeof fakeBoxd>
vi.mock("@boxd-sh/sdk/web", () => ({ Boxd: class { constructor() { return client } } }))

beforeEach(() => {
  vi.useFakeTimers()
  client = fakeBoxd()
})

afterEach(() => { vi.useRealTimers() })

async function run(count = 0) {
  const result = proveLifecycle("unused", count)
  await vi.runAllTimersAsync()
  return result
}

it("waits for a restorable checkpoint and verifies both independent copies", async () => {
  const { machines } = client
  machines.checkpoints.list.mockResolvedValueOnce([{ name: "before-change", status: "pending", available: false }])
  expect(await run()).toEqual({ stage: "complete", cleanup: "verified" })
  expect(machines.checkpoints.list).toHaveBeenCalledTimes(2)
  expect(machines.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ isolated: true, deleteAfter: 900 }))
  expect(machines.fork).toHaveBeenCalledExactlyOnceWith(expect.any(String), expect.objectContaining({ isolated: true, deleteAfter: 900 }))
  expect(machines.delete).toHaveBeenCalledTimes(2)
  expect(await machines.list()).toHaveLength(0)
})

it.each([[0, 1], [1, 2]])("rejects an unsuitable account with %i used slots of %i", async (vmCount, maxVms) => {
  client.orgs.getMachineLimit.mockResolvedValueOnce({ orgId: "test", vmCount, maxVms })
  expect((await run()).stage).toBe("account")
  expect(client.machines.create).not.toHaveBeenCalled()
})

it("refuses incomplete regional lists", async () => {
  const list = await client.machines.list()
  list.unavailable.push("missing")
  client.machines.list.mockResolvedValueOnce(list)
  expect((await run()).stage).toBe("inventory")
  expect(client.machines.create).not.toHaveBeenCalled()
})

it("rechecks capacity before the fork", async () => {
  client.orgs.getMachineLimit.mockResolvedValueOnce({ orgId: "test", vmCount: 0, maxVms: 2 })
    .mockResolvedValueOnce({ orgId: "test", vmCount: 2, maxVms: 2 })
  expect(await run()).toEqual({ stage: "capacity", cleanup: "verified" })
  expect(client.machines.fork).not.toHaveBeenCalled()
})

it.each(["create", "fork"])("recovers from a lost %s response by label", async stage => {
  const { machines } = client
  const create = machines.create.getMockImplementation()!
  const loseResponse = async (options: Options) => {
    await create(options)
    throw new Error("lost response")
  }
  if (stage === "create") machines.create.mockImplementationOnce(loseResponse)
  else machines.fork.mockImplementationOnce((_, options) => loseResponse(options))
  expect(await run()).toEqual({ stage, cleanup: "verified" })
  expect(await machines.list()).toHaveLength(0)
})

it.each(["failed", "pending"])("does not change data when the checkpoint remains %s", async status => {
  client.machines.checkpoints.list.mockResolvedValue([{ name: "before-change", status, available: false }])
  expect(await run()).toEqual({ stage: "checkpoint", cleanup: "verified" })
  expect(client.machines.checkpoints.restore).not.toHaveBeenCalled()
  expect(client.machines.exec.mock.calls.flatMap(([, input]) => input.command)).not.toContain("echo changed > /tmp/innkeep-proof")
})

it("detects a restore that acknowledges without reverting the data", async () => {
  client.machines.checkpoints.restore.mockResolvedValueOnce(undefined)
  expect(await run()).toEqual({ stage: "restore", cleanup: "verified" })
})

it("retries a failed deletion without deleting the other machine twice", async () => {
  client.machines.delete.mockRejectedValueOnce(new Error())
  expect((await run()).cleanup).toBe("verified")
  expect(client.machines.delete).toHaveBeenCalledTimes(3)
})

it("refuses to delete machines whose label changed", async () => {
  const { machines } = client
  machines.checkpoints.restore.mockImplementationOnce(async () => {
    for (const machine of await machines.list()) machine.labels.innkeep = "other"
  })
  expect((await run()).cleanup).toBe("unverified")
  expect(machines.delete).not.toHaveBeenCalled()
})

it("reports unverified cleanup while quota still counts a machine", async () => {
  const limit = client.orgs.getMachineLimit
  limit.mockResolvedValueOnce({ orgId: "test", vmCount: 0, maxVms: 2 })
    .mockResolvedValue({ orgId: "test", vmCount: 1, maxVms: 2 })
  expect(await run()).toEqual({ stage: "complete", cleanup: "unverified" })
})

it.each(["seed", "fork", "checkpoint", "mutate", "restore"])("cleans up after a %s failure", async stage => {
  const { machines } = client
  const failure = new Error("private SDK failure")
  if (stage === "seed") machines.exec.mockRejectedValueOnce(failure)
  if (stage === "fork") machines.fork.mockRejectedValueOnce(failure)
  if (stage === "checkpoint") machines.checkpoints.create.mockRejectedValueOnce(failure)
  if (stage === "mutate") machines.checkpoints.create.mockImplementationOnce(async () => {
    machines.exec.mockRejectedValueOnce(failure)
  })
  if (stage === "restore") machines.checkpoints.restore.mockRejectedValueOnce(failure)
  expect(await run()).toEqual({ stage, cleanup: "verified" })
  expect(await machines.list()).toHaveLength(0)
})

it("does not execute marker commands on an unisolated machine", async () => {
  const { machines } = client
  const create = machines.create.getMockImplementation()!
  machines.create.mockImplementationOnce(options => create({ ...options, isolated: false }))
  expect(await run()).toEqual({ stage: "create", cleanup: "verified" })
  expect(machines.exec).not.toHaveBeenCalled()
})

it.each(["existing", "innkeep-proof", "innkeep-copy"])("protects the pre-existing machine named %s", async name => {
  const { machines, orgs } = client
  const existing = await machines.create({ name, labels: { innkeep: "other" }, isolated: true, deleteAfter: 0 })
  orgs.getMachineLimit.mockImplementation(async () => ({
    orgId: "test", vmCount: (await machines.list()).length, maxVms: 3,
  }))
  const result = await run(1)
  expect(result.stage).toBe(name === "existing" ? "complete" : "inventory")
  expect(machines.waitUntilReady).not.toHaveBeenCalledWith(existing.id)
  expect(machines.delete).not.toHaveBeenCalledWith(existing.id)
  expect(machines.exec).not.toHaveBeenCalledWith(existing.id, expect.anything())
  expect((await machines.list()).map(item => item.id)).toEqual([existing.id])
})
