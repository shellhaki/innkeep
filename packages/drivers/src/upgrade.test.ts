import { beforeEach, expect, it, vi } from "vitest"
import { catalog } from "./catalog"
import { upgradeDriver } from "./upgrade"

const serviceId = crypto.randomUUID()
const upgradeId = crypto.randomUUID()
const machineId = "live"
const live = {
  id: machineId, shared: false, networking: { isolated: true, networks: [] },
  labels: { innkeep: serviceId }, name: "ik-" + serviceId.replaceAll("-", "").slice(0, 16),
}

function fake() {
  let paused = false
  const copies: (typeof live)[] = []
  const machines = {
    get: vi.fn(async () => live),
    list: vi.fn(async () => Object.assign([...copies], { unavailable: [], elsewhere: [] })),
    exec: vi.fn(async (_id: string, input: { command: string }) => {
      if (input.command.includes("docker pause ")) paused = true
      if (input.command.includes("docker unpause ")) paused = false
      return { success: true, stdout: input.command.includes("Config.Image") ? catalog.n8n.previousImage : '{"status":"ok"}' }
    }),
    fork: vi.fn(async (_id: string, options: { name: string; labels: { innkeep: string } }) => {
      expect(paused).toBe(true)
      copies.push({ ...live, ...options, id: "fork" })
    }),
    delete: vi.fn(async () => { copies.pop() }),
  }
  return {
    machines, copies, paused: () => paused,
    orgs: { getMachineLimit: vi.fn(async () => ({ maxVms: 2, vmCount: 1 })) },
  }
}

let client: ReturnType<typeof fake>
vi.mock("@boxd-sh/sdk/web", () => ({ Boxd: class { constructor() { return client } } }))
beforeEach(() => { client = fake() })
const driver = () => upgradeDriver("fake", { machineId, serviceId, upgradeId })

it("checks capacity before touching containers", async () => {
  client.orgs.getMachineLimit.mockResolvedValue({ maxVms: 2, vmCount: 2 })
  await expect(driver().fork()).rejects.toThrow()
  expect(client.machines.exec).not.toHaveBeenCalled()
  expect(client.machines.fork).not.toHaveBeenCalled()
})

it("resumes a paused source when the fork fails", async () => {
  client.machines.fork.mockImplementationOnce(async () => {
    expect(client.paused()).toBe(true)
    throw new Error("fork failed")
  })
  await expect(driver().fork()).rejects.toThrow()
  expect(client.paused()).toBe(false)
})

it("reconciles a lost fork response and never removes the original", async () => {
  const create = client.machines.fork.getMockImplementation()!
  client.machines.fork.mockImplementationOnce(async (id, options) => {
    await create(id, options)
    throw new Error("lost response")
  })
  await expect(driver().fork()).rejects.toThrow()
  await driver().fork()
  expect(client.machines.fork).toHaveBeenCalledTimes(1)
  expect(client.paused()).toBe(false)
  await driver().destroy()
  expect(client.machines.delete).toHaveBeenCalledExactlyOnceWith("fork")
})

it("refuses a copy whose ownership label changed", async () => {
  await driver().fork()
  client.copies[0]!.labels.innkeep = "other"
  await expect(driver().destroy()).rejects.toThrow()
  expect(client.machines.delete).not.toHaveBeenCalled()
})

it("uses only the selected service volume for shared-machine recovery", async () => {
  const driver = upgradeDriver("fake", { serviceId, machineId, upgradeId, slot: 2 })
  await driver.save()
  await driver.checkpointReady()
  await driver.restore()
  const commands = client.machines.exec.mock.calls.map(([, input]) => input.command).join("\n")
  expect(commands).toContain("ikapp2_data")
  expect(commands).toContain("cd /home/boxd/innkeep/ikapp2 ")
  expect(commands).not.toContain("ikapp1")
  expect(commands).toContain("docker compose down --volumes")
})

it("never starts a single-volume rehearsal for a helper-based project", () => {
  expect(() => upgradeDriver("fake", { machineId, serviceId, upgradeId, slot: 1 }, "umami")).toThrow()
  expect(client.machines.exec).not.toHaveBeenCalled()
})
