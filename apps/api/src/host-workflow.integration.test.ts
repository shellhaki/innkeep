import { expect, it, vi } from "vitest"
import { connect } from "@innkeep/db"
import { agentDriver, catalog, failures, serviceDriver, upgradeDriver } from "@innkeep/drivers"
import { ManageHost } from "./host-workflow"
import { Runner } from "./runner"
import { reserveAgent } from "./agent-access"
import { privateName, reserve, type Operation } from "./hosts"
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
  agentDriver: vi.fn(),
}))
vi.mock("./templates", () => ({
  templates: { n8n: 'name: innkeep\nports: "5678:5678"', memos: "compose", umami: "project with db" },
}))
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
    const QUANTUM_KEYRING = JSON.stringify({ active: 1, keys: { 1: btoa("q".repeat(32)) } })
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
      QUANTUM_KEYRING,
      METRICS_ORIGIN: "https://example.test",
      METRICS: { getByName: () => ({ fetch: metrics }) },
      RUNNER: {
        getByName: () => ({
          setup: (operation: Operation) =>
            new Runner({} as DurableObjectState, env as unknown as import("./index").Bindings).setup(
              operation,
            ),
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
      resize: vi.fn(async () => "running"),
      resized: vi.fn(),
      allocate: vi.fn(async () => remote),
      secure: vi.fn(),
      retain: vi.fn(),
      policy: vi.fn(),
      collector: vi.fn(async () => "a".repeat(64)),
      install: vi.fn(),
      address: vi.fn(),
      publish: vi.fn(),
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
      await db.save(user, await seal({ KEYRING, QUANTUM_KEYRING }, user, "fake"))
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
      const upgrade = { action: "rehearse", service: "flow", machine: "dev" } as const
      const plain = await read()
      const occupied = { ...plain, agents: [{}] } as unknown as typeof plain
      expect(reserve(occupied, { ...upgrade, revision: plain.revision })).toBe(false)
      expect(reserve(plain, { ...upgrade, revision: plain.revision })).toBe(true)
      expect(await submit({ action: "stop", service: "notes" })).toBe(true)
      expect((await read()).services.map((s) => s.phase)).toEqual(["Restored", "Stopped"])
      driver.resize.mockRejectedValueOnce(new Error("Resize quota"))
      await expect(submit({ action: "resize", vcpu: 4 })).rejects.toThrow(failures.quota)
      expect((await read()).vcpu).toBe(2)
      driver.checkSlot.mockRejectedValue(new Error("Not ready"))
      await expect(submit({ action: "retry" })).rejects.toThrow(failures.recovery)
      expect((await read()).vcpu).toBe(4)
      driver.checkSlot.mockResolvedValue("https://example.boxd.sh")
      driver.control.mockClear()
      expect(await submit({ action: "retry" })).toBe(true)
      expect(driver.control.mock.calls).toEqual([[remote, 2, "stop", "notes"]])
      expect((await read()).services[1]?.phase).toBe("Stopped")
      expect(await submit({ action: "start", service: "notes" })).toBe(true)
      expect(await submit({ action: "remove", service: "flow", confirm: "notes" })).toBe(false)
      const publication = await read()
      const free = publication.services[0]!.free!
      const probe = vi.fn(async () =>
        Response.json({ data: { userManagement: { showSetupOnFirstLoad: false } } }),
      )
      vi.stubGlobal("fetch", probe)
      await workflow.run(
        {
          instanceId: crypto.randomUUID(),
          payload: { id: publication.id, user, revision: publication.revision, watch: free },
        } as WorkflowEvent<Operation>,
        step,
      )
      expect(probe).toHaveBeenCalledWith(
        "https://example.boxd.sh/rest/settings",
        expect.objectContaining({ redirect: "manual" }),
      )
      expect(driver.publish).toHaveBeenCalledWith(remote, 1)
      const domain = "example-" + crypto.randomUUID() + ".test"
      const item = { hostname: domain, status: "active", ssl: { status: "active" }, id: crypto.randomUUID() }
      Object.assign(env, { CF_API_TOKEN: "fake", CF_ZONE_ID: "fake" })
      const upstream = vi.fn(async (url: string, init: RequestInit) => {
        if (url.includes("dns-query"))
          return Response.json({ Answer: [{ type: 5, name: domain, data: free + "." }] })
        return Response.json({ success: true, result: init.method === "DELETE" ? {} : [item] })
      })
      vi.stubGlobal("fetch", upstream)
      expect(await submit({ action: "bind", domain, service: "flow" })).toBe(true)
      expect(driver.address).toHaveBeenCalledWith(remote, 1, domain)
      expect((await db.addresses.resolve(domain))?.app.name).toBe("flow")
      expect(await submit({ action: "remove", service: "flow", confirm: "flow" })).toBe(true)
      expect(upstream).toHaveBeenCalledWith(
        expect.stringContaining(item.id),
        expect.objectContaining({ method: "DELETE" }),
      )
      expect(await db.addresses.resolve(domain)).toBeUndefined()
      expect(await db.addresses.resolve(free)).toBeUndefined()
      expect(driver.policy).toHaveBeenLastCalledWith(remote, false)
      expect((await read()).services[0]?.name).toBe("notes")
      expect(driver.destroy).not.toHaveBeenCalled()
      expect(await submit({ action: "install", kind: "umami", service: "analytics" })).toBe(true)
      expect(driver.install).toHaveBeenLastCalledWith(
        remote,
        1,
        "project with db",
        expect.stringMatching(/^umami-/),
        "analytics",
        undefined,
      )
      expect(await submit({ action: "restart", service: "analytics" })).toBe(true)
      expect(driver.control).toHaveBeenLastCalledWith(remote, 1, "restart", "analytics")
      driver.checkSlot.mockClear()
      expect(await submit({ action: "resize", vcpu: 2 })).toBe(true)
      expect(driver.checkSlot).toHaveBeenCalledWith(remote, 1)
      expect(await submit({ action: "remove", service: "analytics", confirm: "analytics" })).toBe(true)
      const agent = {
        launch: vi.fn(),
        health: vi.fn(),
        control: vi.fn(),
        keys: vi.fn(async (): Promise<object | undefined> => ({ dns: "dev.boxd.sh", port: 40000, fingerprint: "SHA256:x" })),
      }
      vi.mocked(agentDriver).mockReturnValue(agent as unknown as ReturnType<typeof agentDriver>)
      const operate = async (op: string, extra = {}) => {
        const h = await read()
        const revision = h.revision
        const input = { action: "agent", machine: h.name, revision, agent: "codex", op, ...extra }
        if (!(await reserveAgent(h, input as Parameters<typeof reserveAgent>[1]))) return false
        expect(await hosts.write(h, revision)).toBe(true)
        await execute()
        return true
      }
      agent.health.mockRejectedValueOnce(new Error("Not ready"))
      expect(await operate("install")).toBe(true)
      expect(await read()).toMatchObject({ job: null, agents: [{ kind: "codex", phase: "Running", configured: false }] })
      expect(driver.policy).toHaveBeenLastCalledWith(remote, true)
      expect(await operate("install")).toBe(false)
      // Dokploy controls Docker, so it never shares a machine with an app or an agent.
      expect(await submit({ action: "install", kind: "dokploy", service: "deploys" })).toBe(false)
      const shared = await read()
      const alone = { ...shared, services: [], agents: [] }
      const command = { action: "install", machine: "dev", revision: shared.revision, service: "deploys" } as const
      expect(reserve(alone, { ...command, kind: "dokploy" })).toBe(true)
      const taken = { ...alone, job: null, revision: shared.revision }
      expect(reserve(taken, { ...command, kind: "memos", service: "memo" })).toBe(false)
      expect(
        await reserveAgent(taken, { action: "agent", machine: "dev", revision: shared.revision, agent: "codex", op: "install" }),
      ).toBe(false)
      expect(await operate("finish")).toBe(true)
      expect((await read()).agents![0]!.configured).toBe(true)
      const add = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4f"
      expect(await operate("keys", { add })).toBe(true)
      expect((await read()).access).toMatchObject({ keys: [{ line: add }], endpoint: { port: 40000 } })
      agent.health.mockClear()
      expect(await submit({ action: "resize", vcpu: 4 })).toBe(true)
      expect(agent.health).toHaveBeenCalled()
      expect(await operate("stop")).toBe(true)
      expect(agent.control).toHaveBeenLastCalledWith("stop")
      expect((await read()).agents![0]!.phase).toBe("Stopped")
      expect(await submit({ action: "delete", confirm: "dev" })).toBe(false)
      agent.keys.mockResolvedValue(undefined)
      expect(await operate("remove", { confirm: "codex" })).toBe(true)
      expect(agent.keys).toHaveBeenLastCalledWith({ keys: [] })
      expect(await read()).toMatchObject({ agents: [], access: { keys: [] } })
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
      vi.unstubAllGlobals()
      await db.close()
    }
  },
  60000,
)

it("checks private names, minimum size and upgrade eligibility before reserving a job", () => {
  const target = { machine: "dev", revision: crypto.randomUUID() }
  const host: Parameters<typeof reserve>[0] = {
    id: crypto.randomUUID(),
    name: "dev",
    region: "Frankfurt",
    vcpu: 1,
    remote: "local",
    revision: target.revision,
    services: [],
    job: null,
  }
  for (const service of ["db", "localhost", "innkeep", "docker", "ikapp1-db-1", "127"]) {
    expect(reserve(host, { ...target, action: "install", kind: "memos", service })).toBe(false)
  }
  const install = { ...target, action: "install", kind: "umami", service: "analytics" } as const
  // No current app needs more than the smallest machine, so raise one for this check.
  const release = catalog.umami as { minimum: number }
  const { minimum } = release
  release.minimum = 8192
  expect(reserve(host, install)).toBe(false)
  expect(host.services).toHaveLength(0)
  host.vcpu = 2
  expect(reserve(host, install)).toBe(true)
  expect(host.services[0]?.free).toMatch(/^umami-[a-z0-9]{6}\.innkeep\.tech$/)
  expect(privateName({ ...host.services[0]!, name: "db" })).toBe("ikapp1")
  host.job = null
  Object.assign(host.services[0]!, { phase: "Running", version: "0.0.1" })
  target.revision = host.revision
  expect(reserve(host, { ...target, action: "resize", vcpu: 1 })).toBe(false)
  expect(reserve(host, { ...target, action: "rehearse", service: "analytics" })).toBe(false)
  release.minimum = minimum
})

it.skipIf(!url)("disconnects an unreachable empty server without deleting any machine", async () => {
  const db = await connect(url!)
  const email = crypto.randomUUID() + "@example.test"
  const id = crypto.randomUUID()
  const token = crypto.randomUUID()
  const config = {
    DB: { connectionString: url! },
    KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("a".repeat(32)) } }),
    QUANTUM_KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("q".repeat(32)) } }),
    CF_ACCOUNT_ID: "test",
    CF_API_TOKEN: "test",
    CF_ZONE_ID: "test",
    METRICS: { getByName: () => ({ fetch: async () => new Response() }) },
    RUNNER: {
      getByName: () => new Runner({} as DurableObjectState, config as unknown as import("./index").Bindings),
    },
  }
  const destroy = vi.fn()
  vi.mocked(serviceDriver).mockReturnValue({ destroy } as unknown as ReturnType<typeof serviceDriver>)
  const requests = vi.fn(async (target: string) => {
    if (target.endsWith("/disconnect")) throw Error("offline")
    if (target.includes("/cfd_tunnel?") || target.includes("/dns_records?")) return Response.json({ success: true, result: [] })
    throw Error()
  })
  vi.stubGlobal("fetch", requests)
  try {
    await db.auth.issue(email, "test", token)
    await db.auth.verify(email, "test", token)
    const user = (await db.auth.session(token))!.id
    const hosts = db.hosts(user)
    await db.connectors.issue(user, id, "studio", token)
    await db.connectors.redeem(user, id, token, await seal(config, user + ":" + id, "fake"))
    expect(await db.connectors.finish(user, id, 3, 2048)).toBe(true)
    const h = (await hosts.list())[0]!,
      revision = h.revision
    expect(reserve(h, { action: "delete", machine: h.name, revision, confirm: "other" })).toBe(false)
    expect(reserve(h, { action: "delete", machine: h.name, revision, confirm: h.name })).toBe(true)
    await hosts.write(h, revision)
    const step = {
      async do(_name: string, ...args: unknown[]) {
        return (args.at(-1) as () => Promise<unknown>)()
      },
    } as unknown as WorkflowStep
    await new ManageHost({} as ExecutionContext, config as unknown as import("./index").Bindings).run(
      { payload: { user, id, revision: h.revision } } as WorkflowEvent<Operation>,
      step,
    )
    expect(await hosts.list()).toEqual([])
    expect(await db.connectors.key(user, id)).toBeUndefined()
    expect((await hosts.events()).some((e) => e.text.includes("sudo /opt/innkeep/uninstall"))).toBe(true)
    expect(destroy).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    await db.close()
  }
})
