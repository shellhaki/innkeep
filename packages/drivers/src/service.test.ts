import { beforeEach, expect, it, vi } from "vitest"
import { safeRoute,serviceDriver } from "./service"

const service = crypto.randomUUID()
const id = crypto.randomUUID()
const machine = {
  id, labels: { innkeep: service }, name: "ik-" + service.replaceAll("-", "").slice(0, 16),
  networking: { isolated: true }, shared: false, access: { url: "https://example.boxd.sh" },
}
const route = { isDefault: true, auth: true, authSetting: "on", port: 5678 }
const result = { success: true, stdout: '{"status":"ok"}' }

function fake() {
  let exists = false
  return {
    orgs: { getMachineLimit: vi.fn(async () => ({ vmCount: 0, maxVms: 2 })) },
    machines: {
      list: vi.fn(async () => Object.assign(exists ? [machine] : [], { unavailable: [], elsewhere: [] })),
      create: vi.fn(async () => { exists = true; return machine }),
      resize: vi.fn(),
      waitUntilReady: vi.fn(),
      setAutoHibernateTimeout: vi.fn(),
      setIdleIgnoreOutbound: vi.fn(),
      proxies: { list: vi.fn(async () => [route]), setAuth: vi.fn(), setPort: vi.fn() },
      files: { upload: vi.fn() },
      exec: vi.fn(async () => result),
      setDeleteAfter: vi.fn(),
      delete: vi.fn(async () => { exists = false }),
    },
  }
}

let client: ReturnType<typeof fake>
vi.mock("@boxd-sh/sdk/web", () => ({ Boxd: class { constructor() { return client } } }))
beforeEach(() => { client = fake() })

it("reconciles a lost allocation result without creating another machine", async () => {
  const driver = serviceDriver("fake", service)
  const create = client.machines.create.getMockImplementation()!
  client.machines.create.mockImplementationOnce(async () => {
    await create()
    throw new Error("lost")
  })
  await expect(driver.allocate()).rejects.toThrow()
  expect(await driver.allocate()).toBe(id)
  expect(client.machines.create).toHaveBeenCalledTimes(1)
  await driver.cleanup()
  await driver.cleanup()
  expect(client.machines.delete).toHaveBeenCalledTimes(1)
})

it("refuses to allocate at capacity", async () => {
  client.orgs.getMachineLimit.mockResolvedValue({ vmCount: 2, maxVms: 2 })
  await expect(serviceDriver("fake", service).allocate()).rejects.toThrow()
  expect(client.machines.create).not.toHaveBeenCalled()
})

it("never launches or discloses a URL with an unauthenticated proxy", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  client.machines.proxies.list.mockResolvedValue([{ ...route, auth: false }])
  await expect(driver.secure(id)).rejects.toThrow()
  await expect(driver.start(id, "compose")).rejects.toThrow()
  await expect(driver.healthy(id)).rejects.toThrow()
  expect(client.machines.exec).not.toHaveBeenCalled()
})

it.each(["secure", "start", "health", "retain", "cleanup"])("recovers from a transient %s failure", async stage => {
  const driver = serviceDriver("fake", service)
  const { machines } = client
  await driver.allocate()
  const failure = new Error("temporary")
  const actions = {
    secure: () => driver.secure(id),
    start: () => driver.start(id, "compose"),
    health: () => driver.healthy(id),
    retain: () => driver.retain(id),
    cleanup: () => driver.cleanup(),
  }
  if (stage === "secure") machines.proxies.setPort.mockRejectedValueOnce(failure)
  if (stage === "start") machines.files.upload.mockRejectedValueOnce(failure)
  if (stage === "retain") machines.setDeleteAfter.mockRejectedValueOnce(failure)
  if (stage === "cleanup") machines.delete.mockRejectedValueOnce(failure)
  for (const [name, action] of Object.entries(actions)) {
    if (stage === "health" && name === stage) machines.exec.mockRejectedValueOnce(failure)
    if (name === stage) await expect(action()).rejects.toThrow()
    await action()
  }
  expect(machines.create).toHaveBeenCalledTimes(1)
  expect(await machines.list()).toHaveLength(0)
})

it("returns only a collector hash and retries setup on the same machine", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  const { machines } = client
  const hash = "f".repeat(64)
  machines.exec.mockResolvedValue({ success: true, stdout: hash + "  -\n" })
  machines.files.upload.mockRejectedValueOnce(new Error("upload interrupted"))
  const install = () => driver.collector(id, "https://example.com/samples", "compose", "source")
  await expect(install()).rejects.toThrow()
  expect(await install()).toBe(hash)
  expect(machines.create).toHaveBeenCalledTimes(1)
  expect(machines.files.upload).not.toHaveBeenCalledWith(id, expect.stringMatching(/\/token$/), expect.anything())
})

it("lets Memos sleep despite collector uploads after private setup", async () => {
  const { machines } = client
  const driver = serviceDriver("fake", service, "memos")
  machines.proxies.list.mockResolvedValue([{ ...route, port: 5230 }])
  machines.exec.mockResolvedValue({ success: true, stdout: "Service ready." })
  await driver.allocate()
  expect(machines.create).toHaveBeenCalledWith(expect.objectContaining({
    config: { autoSuspendTimeout: 0, idleIgnoreOutbound: true },
  }))
  await driver.secure(id)
  expect(machines.setAutoHibernateTimeout).toHaveBeenCalledWith(id, 0)
  expect(await driver.healthy(id)).toBe(machine.access.url)
  await driver.retain(id)
  expect(machines.setIdleIgnoreOutbound).toHaveBeenCalledWith(id, true)
  expect(machines.setAutoHibernateTimeout).toHaveBeenLastCalledWith(id, 900)
})

it("keeps n8n awake independently of the standby timer", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  await driver.secure(id)
  expect(client.machines.setAutoHibernateTimeout).toHaveBeenCalledWith(id, 0)
})

it("keeps Kuma private until database setup is complete", async () => {
  const { machines } = client
  const driver = serviceDriver("fake", service, "uptime-kuma")
  machines.proxies.list.mockResolvedValue([{ ...route, port: 3001 }])
  await driver.allocate()
  await driver.secure(id)
  expect(machines.proxies.setPort).toHaveBeenCalledWith(id, 3001)
  machines.exec.mockResolvedValueOnce({ success: true, stdout: '{"type":"setup-database"}' })
  await expect(driver.healthy(id)).rejects.toThrow()
  machines.exec.mockResolvedValueOnce({ success: true, stdout: '{"type":"entryPage"}' })
  expect(await driver.healthy(id)).toBe(machine.access.url)
})

it("refuses to delete a machine whose service label changed", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  const list = await client.machines.list()
  const actual = list[0]!
  actual.labels = { innkeep: "other" }
  try {
    await expect(driver.destroy(id)).rejects.toThrow()
    expect(client.machines.delete).not.toHaveBeenCalled()
  } finally {
    actual.labels = { innkeep: service }
  }
})

it("deletes only the recorded machine and tolerates redelivery", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  await driver.destroy("unrelated")
  expect(client.machines.delete).not.toHaveBeenCalled()
  await driver.destroy(id)
  await driver.destroy(id)
  expect(client.machines.delete).toHaveBeenCalledExactlyOnceWith(id)
})

it("creates a private named proxy before launching each project and deletes only its own volume", async () => {
  const { machines } = client
  const driver = serviceDriver("fake", service)
  const base = { ...route, port: 65534 }
  const app = {
    ...route,
    port: 10001,
    isDefault: false,
    name: "ikapp1",
    machineId: id,
    domain: "ikapp1.example.boxd.sh",
  }
  const sibling = { ...app, name: "ikapp2", port: 10002 }
  const create = vi.fn(async () => machines.proxies.list.mockResolvedValue([base, app, sibling]))
  const remove = vi.fn()
  Object.assign(machines.proxies, { create, delete: remove })
  await driver.allocate({ region: "New York", vcpu: 4 })
  expect(machines.create).toHaveBeenCalledWith(
    expect.objectContaining({ region: "nyc", config: expect.objectContaining({ vcpu: 4 }) }),
  )
  machines.proxies.list.mockResolvedValue([base, sibling])
  await driver.install(id, 1, 'name: innkeep\nports: "5678:5678"')
  expect(create).toHaveBeenCalledExactlyOnceWith(id, "ikapp1", 10001, { auth: "on" })
  expect(machines.files.upload).toHaveBeenCalledWith(
    id,
    "/home/boxd/innkeep/ikapp1/compose.yaml",
    'name: ikapp1\nports: "10001:5678"',
  )
  expect(await driver.checkSlot(id, 1)).toBe("https://ikapp1.example.boxd.sh")
  await driver.publish(id,1)
  expect(machines.proxies.setAuth).toHaveBeenCalledWith(id,"off",{name:"ikapp1"})
  await expect(driver.address(id,1,"evil.org\nOTHER=value")).rejects.toThrow()
  await driver.address(id,1,"example.org")
  expect(machines.files.upload).toHaveBeenCalledWith(id,"/home/boxd/innkeep/ikapp1/origin","ORIGIN=https://example.org\n")
  await driver.control(id, 1, "stop")
  await driver.control(id, 1, "start")
  await driver.control(id, 1, "remove")
  expect(remove).toHaveBeenCalledExactlyOnceWith(id, "ikapp1")
  expect(JSON.stringify(machines.exec.mock.calls)).not.toContain("ikapp2")
  expect(machines.delete).not.toHaveBeenCalled()
})

it("reads logs only from a running machine and never wakes a sleeping one", async () => {
  const driver = serviceDriver("fake", service)
  expect(await driver.logs(id, 2, "runtime")).toEqual({ state: "missing" })
  await driver.allocate()
  const at = (status: string) =>
    client.machines.list.mockResolvedValue(
      Object.assign([{ ...machine, status }], { unavailable: [], elsewhere: [] }),
    )
  const umami = serviceDriver("fake", service, "umami")
  at("stopped")
  expect(await umami.password(id, 2)).toBeNull()
  at("hibernated")
  expect(await umami.password(id, 2)).toBeNull()
  expect(await driver.logs(id, 2, "runtime")).toEqual({ state: "asleep" })
  expect(client.machines.exec).not.toHaveBeenCalled()
  at("running")
  expect(await driver.logs(id, 2, "runtime")).toEqual({ state: "ready", text: result.stdout })
  expect(client.machines.exec).toHaveBeenCalledExactlyOnceWith(id, {
    command: expect.stringMatching(/^cd \/home\/boxd\/innkeep\/ikapp2 [^]*docker compose logs/),
  })
  await driver.logs(id, 2, "install")
  expect(client.machines.exec).toHaveBeenLastCalledWith(id, { command: expect.stringContaining("launch.log") })
})

it("shows a generated password in the form the app accepted", async () => {
  await serviceDriver("fake", service).allocate()
  client.machines.list.mockResolvedValue(
    Object.assign([{ ...machine, status: "running" }], { unavailable: [], elsewhere: [] }),
  )
  client.machines.exec.mockResolvedValue({ success: true, stdout: "a".repeat(64) + "\n" })
  expect(await serviceDriver("fake", service, "dokploy").password(id, 1)).toBe("Ik-" + "a".repeat(64))
  expect(await serviceDriver("fake", service, "umami").password(id, 1)).toBe("a".repeat(64))
})

it("refuses unprotected sibling routes before launching a service", async () => {
  const driver = serviceDriver("fake", service)
  await driver.allocate()
  client.machines.proxies.list.mockResolvedValue([
    { ...route, port: 65534 },
    { ...route, isDefault: false, auth: false },
  ])
  await expect(driver.install(id, 1, "invalid")).rejects.toThrow("Unsafe route")
  expect(client.machines.exec).not.toHaveBeenCalled()
})

it("allows only explicitly published slot and machine pairs to have auth off",()=>{
 const r={isDefault:false,auth:false,authSetting:"off",port:10001,machineId:id,name:"ikapp1"}
 expect(safeRoute(r,id,[1])).toBe(true)
 expect(safeRoute(r,id,[])).toBe(false)
 for(const change of [{name:"other"},{machineId:"other"},{port:10002},{isDefault:true},{authSetting:"inherit"}])
   expect(safeRoute({...r,...change},id,[1])).toBe(false)
})

it("checks ownership and memory and reconciles a lost resize result", async () => {
  const driver = serviceDriver("fake", service)
  const { machines } = client
  const current = { ...machine, status: "running", resources: { vcpu: 2 } }
  machines.list.mockResolvedValue(Object.assign([current], { unavailable: [], elsewhere: [] }))
  await expect(driver.resize("other", 4, async () => true)).rejects.toThrow()
  await expect(driver.resize(id, 1, async () => false)).rejects.toThrow("Insufficient memory")
  expect(machines.resize).not.toHaveBeenCalled()
  machines.resize.mockImplementationOnce(() => {
    current.resources.vcpu = 4
    throw new Error("lost")
  })
  await expect(driver.resize(id, 4, async () => true)).rejects.toThrow()
  await driver.resize(id, 4, async () => true)
  expect(machines.resize).toHaveBeenCalledOnce()
})
