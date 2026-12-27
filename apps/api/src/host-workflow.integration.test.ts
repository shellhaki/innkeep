import { expect, it, vi } from "vitest"
import { connect } from "@innkeep/db"
import { failures, serviceDriver, upgradeDriver } from "@innkeep/drivers"
import { ManageHost } from "./host-workflow"
import { Runner } from "./runner"
import { reserve, type Operation } from "./hosts"
import { seal } from "./keys"
import { NonRetryableError } from "cloudflare:workflows"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"

vi.mock("cloudflare:workflows", () => ({ NonRetryableError: class extends Error {} }))
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
  WorkflowEntrypoint: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}))
vi.mock("@innkeep/drivers", async (original) => ({
  ...(await original<typeof import("@innkeep/drivers")>()),
  serviceDriver: vi.fn(),
  upgradeDriver: vi.fn(),
}))
vi.mock("./templates", () => ({ templates: { n8n: 'name: innkeep\nports: "5678:5678"', memos: "compose" } }))
vi.mock("../generated/collector.txt", () => ({ default: "collector" }))
vi.mock("../../collector/compose.yaml", () => ({ default: "metrics" }))

const url = process.env.INNKEEP_TEST_DATABASE_URL
it.skipIf(!url)(
  "creates one host, manages independent apps, retries a failed installation and deletes only the empty host",
  async () => {
    const db = await connect(url!)
    const user = crypto.randomUUID()
    const remote = crypto.randomUUID()
    const KEYRING = JSON.stringify({ active: 1, keys: { 1: btoa("a".repeat(32)) } })
    const metrics = vi.fn(async () => new Response(null, { status: 204 }))
    let connections = 0
    const env = {
      DB: {
        get connectionString() {
          connections++
          return url!
        },
      },
      KEYRING,
      METRICS_ORIGIN: "https://example.test",
      METRICS: { getByName: () => ({ fetch: metrics }) },
      RUNNER: {
        getByName: () => ({
          async run(...args: Parameters<Runner["run"]>) {
            // Each call is a separate Worker invocation with its own request allowance.
            const before = connections
            const runner = new Runner({} as DurableObjectState, env as unknown as import("./index").Bindings)
            const result = await runner.run(...args)
            connections = before
            return result
          },
        }),
      },
    }
    const workflow = new ManageHost({} as ExecutionContext, env as unknown as import("./index").Bindings)
    const driver = {
      allocate: vi.fn(async () => remote),
      secure: vi.fn(),
      retain: vi.fn(),
      policy: vi.fn(),
      collector: vi.fn(async () => "a".repeat(64)),
      install: vi.fn(),
      checkSlot: vi.fn(async () => "https://example.boxd.sh"),
      control: vi.fn(),
      destroy: vi.fn(),
      gone: vi.fn(async () => false),
    }
    vi.mocked(serviceDriver).mockReturnValue(driver as unknown as ReturnType<typeof serviceDriver>)
    const step = {
      async do(_name: string, ...args: Array<unknown>) {
        const task = args.at(-1) as () => Promise<unknown>
        const { retries } = (args.length > 1 ? args[0] : {}) as { retries?: { limit: number } }
        for (let left = retries?.limit ?? 0; ; left--) {
          try {
            return await task()
          } catch (error) {
            if (!left || error instanceof NonRetryableError) throw error
          }
        }
      },
    } as unknown as WorkflowStep
    const hosts = db.hosts(user)
    const read = async () => (await hosts.list())[0]!
    async function execute() {
      const { id, revision } = await read()
      connections = 0
      await workflow.run({ payload: { id, user, revision } } as WorkflowEvent<Operation>, step)
    }
    async function submit(change: object) {
      const h = await read()
      const revision = h.revision
      const input = { ...change, machine: h.name, revision } as Parameters<typeof reserve>[1]
      if (!reserve(h, input)) return false
      expect(await hosts.write(h, revision)).toBe(true)
      await execute()
      return true
    }
    try {
      await db.save(user, await seal(KEYRING, user, "fake"))
      await hosts.create({ name: "dev", region: "Frankfurt", vcpu: 2 })
      driver.allocate.mockRejectedValueOnce(new Error("Machine limit reached"))
      await expect(execute()).rejects.toThrow()
      expect((await read()).job).toMatchObject({ failed: true, reason: failures.limit })
      expect(driver.allocate).toHaveBeenCalledTimes(1)
      driver.retain.mockRejectedValue(new Error("bxd_secret"))
      await expect(submit({ action: "retry" })).rejects.toThrow()
      expect(await read()).toMatchObject({ remote, job: { failed: true, reason: failures.unknown } })
      driver.retain.mockReset()
      driver.allocate.mockClear()
      metrics.mockClear()
      expect(await submit({ action: "retry" })).toBe(true)
      expect((await read()).job).toBeNull()
      expect((await read()).remote).toBe(remote)
      expect(metrics).toHaveBeenCalledTimes(2)
      expect(await submit({ action: "install", kind: "n8n", service: "flow" })).toBe(true)
      driver.checkSlot.mockRejectedValue(new Error("Not ready"))
      await expect(submit({ action: "install", kind: "memos", service: "notes" })).rejects.toThrow()
      expect(driver.checkSlot.mock.calls.length).toBeGreaterThan(40)
      expect(connections).toBeLessThan(5)
      expect(await read()).toMatchObject({
        services: [{ phase: "Running" }, { phase: "Failed" }],
        job: { failed: true, reason: failures.health },
      })
      driver.checkSlot.mockReset()
      driver.checkSlot.mockResolvedValue("https://example.boxd.sh")
      expect(await submit({ action: "retry" })).toBe(true)
      expect((await read()).services.map((s) => s.slot)).toEqual([1, 2])
      const before = await read()
      before.services[0]!.version = "2.50.19"
      await hosts.write(before, before.revision)
      const trial = {
        capacity: vi.fn(),
        fork: vi.fn(),
        prepare: vi.fn(),
        download: vi.fn(),
        start: vi.fn(),
        verify: vi.fn(async (onFork: boolean) => {
          if (!onFork) throw new Error("failed probe")
        }),
        validate: vi.fn(),
        stop: vi.fn(),
        save: vi.fn(),
        checkpointReady: vi.fn(),
        restore: vi.fn(),
        restart: vi.fn(),
        verifyRecovery: vi.fn(),
        destroy: vi.fn(),
      }
      vi.mocked(upgradeDriver).mockReturnValue(trial as unknown as ReturnType<typeof upgradeDriver>)
      Object.assign(step, {
        waitForEvent: async () => {
          const paused = await read()
          expect(paused.services[0]?.phase).toBe("Awaiting approval")
          expect(trial.stop).not.toHaveBeenCalled()
          return { payload: { revision: paused.revision } }
        },
      })
      expect(await submit({ action: "rehearse", service: "flow" })).toBe(true)
      const recovered = await read()
      expect(recovered.services[0]).toMatchObject({ version: "2.50.19", phase: "Restored" })
      expect(recovered.services[1]).toEqual(before.services[1])
      expect(trial.restore).toHaveBeenCalledOnce()
      expect(trial.destroy).toHaveBeenCalledOnce()
      expect(upgradeDriver).toHaveBeenCalledWith(
        "fake",
        expect.objectContaining({ slot: 1, machineId: remote }),
        "n8n",
      )
      expect(await submit({ action: "delete", confirm: "dev" })).toBe(false)
      expect(await submit({ action: "stop", service: "notes" })).toBe(true)
      expect((await read()).services.map((s) => s.phase)).toEqual(["Restored", "Stopped"])
      expect(await submit({ action: "start", service: "notes" })).toBe(true)
      expect(await submit({ action: "remove", service: "flow", confirm: "notes" })).toBe(false)
      expect(await submit({ action: "remove", service: "flow", confirm: "flow" })).toBe(true)
      expect(driver.policy).toHaveBeenLastCalledWith(remote, false)
      expect((await read()).services[0]?.name).toBe("notes")
      expect(driver.destroy).not.toHaveBeenCalled()
      driver.gone.mockResolvedValue(true)
      driver.control.mockClear()
      expect(await submit({ action: "remove", service: "notes", confirm: "notes" })).toBe(true)
      expect(driver.control).not.toHaveBeenCalled()
      expect(await submit({ action: "delete", confirm: "dev" })).toBe(true)
      expect(driver.destroy).toHaveBeenCalledExactlyOnceWith(remote)
      expect(driver.allocate).toHaveBeenCalledTimes(1)
      expect(await hosts.list()).toEqual([])
      expect((await hosts.events()).map((e) => e.text)).toContain("Machine deleted")
      expect(await db.hosts(crypto.randomUUID()).events()).toEqual([])
    } finally {
      await db.close()
    }
  },
  60000,
)
