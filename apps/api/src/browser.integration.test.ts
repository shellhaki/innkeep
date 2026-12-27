import { expect, it, vi, afterEach } from "vitest"
import { connect, type Host } from "@innkeep/db"
import { agentDriver, boxdIdentity, failures, serviceDriver } from "@innkeep/drivers"
import api from "./index"

vi.mock("@innkeep/drivers", async (original) => ({
  ...(await original<typeof import("@innkeep/drivers")>()),
  boxdIdentity: vi.fn(),
  serviceDriver: vi.fn(),
  agentDriver: vi.fn(),
}))

const url = process.env.INNKEEP_TEST_DATABASE_URL
const create = vi.fn()
const status = vi.fn(async () => ({ status: "running" }))
const env = {
  DB: { connectionString: url! },
  SERVICE_SECRET: "s".repeat(32),
  KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("a".repeat(32)) } }),
  QUANTUM_KEYRING: JSON.stringify({ active: 1, keys: { 1: btoa("q".repeat(32)) } }),
  CF_API_TOKEN: "test",
  CF_ZONE_ID: "test",
  RESEND_API_KEY: "mail-test",
  EMAIL_FROM: "test@example.test",
  HOSTS: { create, get: async () => ({ status }) },
  METRICS: { getByName: vi.fn(() => ({ fetch: async () => new Response(null, { status: 204 }) })) },
}
const request = (
  path: string,
  cookie = "",
  body?: object,
  method = body ? "POST" : "GET",
  extra: Record<string, string> = {},
) =>
  api.request(
    "/browser/" + path,
    {
      method,
      headers: { Origin: "https://innkeep.tech", Cookie: cookie, "Content-Type": "application/json", "X-Client-IP": crypto.randomUUID(), ...extra },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
    env,
  )
async function login() {
  const email = crypto.randomUUID() + "@example.test"
  let code = ""
  vi.stubGlobal(
    "fetch",
    vi.fn(async (address: string, init: RequestInit) => {
      expect(address).toBe("https://api.resend.com/emails")
      const message = JSON.parse(String(init.body))
      expect(message.to).toEqual([email])
      code = message.text.match(/\d{6}/)[0]
      return new Response()
    }),
  )
  const sent = await request("code", "", { email })
  expect(sent.status).toBe(204)
  expect(await sent.text()).toBe("")
  const result = await request("verify", "", { email, code })
  expect(result.status).toBe(204)
  const header = result.headers.get("Set-Cookie")!
  expect(header).toContain("HttpOnly")
  expect(header).toContain("Secure")
  expect(header).toMatch(/SameSite=Strict/i)
  expect((await request("verify", "", { email, code })).status).toBe(401)
  return header.split(";")[0]!
}
afterEach(() => vi.unstubAllGlobals())
it.skipIf(!url)(
  "signs in before linking, isolates two users, protects every command and invalidates sign-out",
  async () => {
    const owner = await login()
    const other = await login()
    const link = { apiKey: "bxd_fake", confirm: true }
    expect((await request("workspace")).status).toBe(401)
    expect((await request("boxd", "", link, "PUT")).status).toBe(401)
    expect((await request("workspace", owner)).status).toBe(200)
    expect(await (await request("workspace", owner)).json()).toMatchObject({ connected: false, machines: [] })
    const machine = { action: "create", name: "server", region: "Frankfurt", vcpu: 1 }
    expect((await request("workspace", owner, machine)).status).toBe(409)
    vi.mocked(boxdIdentity).mockResolvedValue(crypto.randomUUID())
    expect((await request("boxd", owner, { ...link, confirm: false }, "PUT")).status).toBe(400)
    expect((await request("boxd", owner, link, "PUT")).status).toBe(204)
    expect((await request("boxd", other, link, "PUT")).status).toBe(409)
    vi.mocked(boxdIdentity).mockResolvedValue(crypto.randomUUID())
    expect((await request("boxd", owner, link, "PUT")).status).toBe(409)
    expect((await request("workspace", owner, { ...machine, vcpu: 1.5 })).status).toBe(400)
    expect((await request("workspace", owner, machine)).status).toBe(202)
    expect((await request("workspace", owner, machine)).status).toBe(409)
    expect(create).toHaveBeenCalledTimes(1)
    const first = async () => {
      const body = (await (await request("workspace", owner)).json()) as { machines: Host[] }
      return body.machines[0]!
    }
    const job = async () => (await first()).job
    expect(await job()).toEqual({ action: "create" })
    status.mockRejectedValueOnce(new Error("not found"))
    expect(await job()).toEqual({ action: "create" })
    status.mockResolvedValueOnce({ status: "errored" })
    expect(await job()).toMatchObject({ failed: true, reason: failures.interrupted })
    const dead = await first()
    const retry = { action: "retry", machine: "server", revision: dead.revision }
    expect((await request("workspace", other, retry)).status).toBe(404)
    expect((await request("workspace", owner, retry)).status).toBe(202)
    expect(create.mock.calls[1]![0].id).not.toBe(dead.revision)
    status.mockRejectedValueOnce(new Error("not found"))
    create.mockRejectedValueOnce(new Error("unavailable"))
    expect((await request("workspace", other, { ...machine, name: "none" })).status).toBe(409)
    status.mockResolvedValueOnce({ status: "errored" })
    const again = await first()
    status.mockRejectedValueOnce(new Error("not found"))
    expect((await request("workspace", owner, { ...retry, revision: again.revision })).status).toBe(503)
    expect(await job()).toMatchObject({ failed: true })
    const { user } = create.mock.calls[0]![0].params
    const db = await connect(url!)
    const hosts = db.hosts(user)
    const host = (await hosts.list())[0]!
    host.remote = crypto.randomUUID()
    host.job = null
    await hosts.write(host, host.revision)
    const target = { machine: "server", revision: host.revision }
    const install = { ...target, action: "install", service: "notes", kind: "memos" }
    const resize = { ...target, action: "resize", vcpu: 4 }
    expect((await request("workspace", owner, { ...resize, vcpu: 3 })).status).toBe(400)
    expect((await request("workspace", owner, { ...resize, revision: crypto.randomUUID() })).status).toBe(409)
    for (const body of [
      resize,
      install,
      ...["bind", "check", "unbind"].map((action) => ({
        ...target,
        service: "notes",
        domain: "app.example.org",
        action,
      })),
      { ...target, action: "delete", confirm: "server" },
      { ...target, action: "remove", service: "notes", confirm: "notes" },
      ...["start", "stop", "restart", "rehearse", "apply"].map((action) => ({
        ...target,
        action,
        service: "notes",
      })),
      { ...target, action: "retry" },
    ]) {
      expect((await request("workspace", other, body)).status).toBe(404)
    }
    expect((await request("metrics/" + host.remote + "/ticket", other, {})).status).toBe(404)
    expect(env.METRICS.getByName).not.toHaveBeenCalled()
    expect((await request("metrics/" + host.remote + "/ticket", owner, {})).status).toBe(204)
    const race = await Promise.all([
      request("workspace", owner, install),
      request("workspace", owner, install),
    ])
    expect(race.map((r) => r.status).sort()).toEqual([202, 409])
    expect((await hosts.list())[0]!.services).toHaveLength(1)
    const ready = (await hosts.list())[0]!
    Object.assign(ready.services[0]!, { url: "https://app.boxd.sh", phase: "Running" })
    ready.job = null
    await hosts.write(ready, ready.revision)
    expect(ready.services[0]!.free).toMatch(/^memos-[a-hj-km-np-z2-9]{6}\.innkeep\.tech$/)
    ready.vcpu = 2
    await hosts.write(ready, ready.revision)
    env.METRICS.getByName.mockReturnValueOnce({ fetch: async () => Response.json({ memoryBytes: 3800 * 1048576 }) })
    expect((await request("workspace", owner, { ...resize, revision: ready.revision, vcpu: 1 })).status).toBe(422)
    expect((await hosts.list())[0]).toMatchObject({ vcpu: 2, job: null })
    const open = { machine: "server", service: "notes", ticket: crypto.randomUUID() }
    expect((await request("open", other, open)).status).toBe(404)
    expect((await request("open", owner, open)).status).toBe(204)
    const credentials = { machine: "server", service: "notes" }
    expect((await request("credentials", owner, credentials)).status).toBe(404)
    ready.services[0]!.kind = "umami"
    await hosts.write(ready, ready.revision)
    expect((await request("credentials", other, credentials)).status).toBe(404)
    expect((await request("credentials", "", credentials)).status).toBe(401)
    const password = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce("a".repeat(64))
    vi.mocked(serviceDriver).mockReturnValue({ password } as unknown as ReturnType<typeof serviceDriver>)
    expect((await request("credentials", owner, credentials)).status).toBe(409)
    const revealed = await request("credentials", owner, credentials)
    expect(revealed.headers.get("Cache-Control")).toContain("no-store")
    expect(await revealed.json()).toEqual({ password: "a".repeat(64) })
    expect(password).toHaveBeenCalledWith(host.remote, 1)
    ready.services[0]!.kind = "memos"
    await hosts.write(ready, ready.revision)
    const logs = vi.fn(async () => ({ state: "ready", text: "hello" }))
    vi.mocked(serviceDriver).mockReturnValue({ logs } as unknown as ReturnType<typeof serviceDriver>)
    expect((await request("logs/server/notes/runtime")).status).toBe(401)
    expect((await request("logs/server/notes/runtime", other)).status).toBe(404)
    expect((await request("logs/server/other/runtime", owner)).status).toBe(404)
    expect((await request("logs/server/notes/etc", owner)).status).toBe(404)
    expect(logs).not.toHaveBeenCalled()
    const shown = await request("logs/server/notes/runtime", owner)
    expect(shown.headers.get("Cache-Control")).toContain("no-store")
    expect(await shown.json()).toEqual({ state: "ready", text: "hello" })
    expect(logs).toHaveBeenCalledWith(host.remote, 1, "runtime")
    logs.mockRejectedValueOnce(new Error("bxd_secret"))
    const broken = await request("logs/server/notes/runtime", owner)
    expect([broken.status, await broken.text()]).toEqual([502, ""])

    // Agents: another user can neither change them, read their log nor open a terminal.
    const step = async (body: object, cookie = owner) => {
      const current = (await hosts.list())[0]!
      const result = await request("workspace", cookie, {
        action: "agent", machine: "server", revision: current.revision, agent: "codex", ...body,
      })
      const next = (await hosts.list())[0]!
      return { status: result.status, host: next }
    }
    const settle = async (change: (h: Host) => void) => {
      const h = (await hosts.list())[0]!
      change(h)
      h.job = null
      await hosts.write(h, h.revision)
      return h
    }
    expect((await step({ op: "install" }, other)).status).toBe(404)
    expect((await step({ op: "install" }, "")).status).toBe(401)
    expect((await step({ op: "install", agent: "claude-code" })).status).toBe(400)
    expect((await step({ op: "install", agent: "codex; id" })).status).toBe(400)
    expect((await step({ op: "start" })).status).toBe(409)
    expect((await step({ op: "install" })).status).toBe(202)
    expect((await step({ op: "install", agent: "pi" })).status).toBe(409)
    await settle((h) => (h.agents![0]!.phase = "Running"))
    const socket = vi.fn(async () => { throw new Error("bxd_secret") })
    const agentLogs = vi.fn(async () => ({ state: "ready", text: "built" }))
    vi.mocked(agentDriver).mockReturnValue({ socket, logs: agentLogs } as unknown as ReturnType<typeof agentDriver>)
    const door = "terminal/server/codex/shell/1"
    const ticket = "ab".repeat(32)
    const buy = (cookie: string, path = door) => request(path, cookie, undefined, "POST", { "X-Innkeep-Ticket": ticket })
    const enter = (cookie: string, path = door, token = ticket) =>
      request(path, cookie, undefined, "GET", {
        Upgrade: "websocket", "Sec-WebSocket-Protocol": "innkeep.v1, " + token,
      })
    expect((await buy("")).status).toBe(401)
    expect((await buy(other)).status).toBe(404)
    expect((await buy(owner, "terminal/server/pi/shell/1")).status).toBe(404)
    expect((await buy(owner, "terminal/server/codex/root/1")).status).toBe(400)
    expect((await buy(owner, "terminal/server/codex/shell/7")).status).toBe(400)
    expect((await enter(owner)).status).toBe(401)
    expect((await buy(owner)).status).toBe(204)
    expect((await enter(other)).status).toBe(401)
    expect((await enter(owner, "terminal/server/codex/shell/2")).status).toBe(401)
    expect((await enter(owner, door, "cd".repeat(32))).status).toBe(401)
    expect((await request(door, owner)).status).toBe(426)
    expect(socket).not.toHaveBeenCalled()
    const refused = await enter(owner)
    expect([refused.status, await refused.text()]).toEqual([502, ""])
    expect(socket).toHaveBeenCalledExactlyOnceWith("shell", 1)
    expect((await enter(owner)).status).toBe(401)
    expect((await request("agent-logs/server/codex", other)).status).toBe(404)
    expect((await request("agent-logs/server/pi", owner)).status).toBe(404)
    expect(agentLogs).not.toHaveBeenCalled()
    expect(await (await request("agent-logs/server/codex", owner)).json()).toEqual({ state: "ready", text: "built" })
    const line = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4f"
    expect((await step({ op: "keys", add: line }, other)).status).toBe(404)
    for (const bad of ["ssh-ed25519 AAAA", 'command="id" ' + line, line + "\nssh-rsa AAAA", "-----BEGIN KEY-----"])
      expect((await step({ op: "keys", add: bad })).status).toBe(409)
    const added = await step({ op: "keys", add: line + " me@laptop" })
    expect(added.status).toBe(202)
    expect(added.host.access!.keys).toEqual([{ line, fingerprint: expect.stringMatching(/^SHA256:/) }])
    const listed = await (await request("workspace", owner)).text()
    expect(listed).toContain(added.host.access!.keys[0]!.fingerprint)
    expect(listed).not.toContain(line)
    await settle(() => {})
    expect((await step({ op: "remove", confirm: "pi" })).status).toBe(409)
    expect((await step({ op: "remove", confirm: "codex" })).status).toBe(202)
    Object.assign(ready, await settle((h) => { h.agents = []; h.access = { keys: [] } }))
    // Force the first candidate to collide with the existing service.
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
    const bytes = [...ready.services[0]!.free!.slice(6, 12)].map((c) => alphabet.indexOf(c))
    const random = crypto.getRandomValues.bind(crypto)
    const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation((buffer) => {
      if (bytes.length && buffer instanceof Uint8Array && buffer.length === 1) {
        buffer[0] = bytes.shift()!
        return buffer
      }
      return random(buffer)
    })
    try {
      const second = { ...install, revision: ready.revision, service: "notebook" }
      expect((await request("workspace", owner, { ...second, kind: "envi" })).status).toBe(202)
      expect(bytes).toHaveLength(0)
      const [firstApp, secondApp] = (await hosts.list())[0]!.services
      expect(firstApp!.free).toBe(ready.services[0]!.free)
      const { email } = (await (await request("workspace", owner)).json()) as { email: string }
      expect(secondApp!.admin).toBe(email)
      expect(firstApp!.admin).toBeUndefined()
      expect(secondApp!.free).not.toBe(firstApp!.free)
    } finally {
      spy.mockRestore()
    }
    expect(JSON.stringify(await db.read(user))).not.toContain(link.apiKey)
    await db.close()
    expect((await request("logout", owner, {})).status).toBe(204)
    expect((await request("workspace", owner)).status).toBe(401)
  },
  60000,
)

it.skipIf(!url)(
  "allows immediate retry after failed delivery and rejects the unsent code",
  async () => {
    const email = crypto.randomUUID() + "@example.test"
    let code = ""
    const deliver = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.redirect).toBe("manual")
      code = JSON.parse(String(init.body)).text.match(/\d{6}/)[0]
      return new Response(null, { status: 307 })
    })
    vi.stubGlobal("fetch", deliver)
    expect((await request("code", "", { email })).status).toBe(502)
    expect(code).toMatch(/^\d{6}$/)
    expect((await request("verify", "", { email, code })).status).toBe(401)
    deliver.mockRejectedValueOnce(new Error("timeout"))
    expect((await request("code", "", { email })).status).toBe(502)
    deliver.mockResolvedValueOnce(new Response())
    expect((await request("code", "", { email })).status).toBe(204)
    expect((await request("code", "", { email })).status).toBe(429)
  },
  20000,
)
