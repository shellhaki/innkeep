import { URL } from "node:url"
import { readFileSync } from "node:fs"
import { it, expect, afterEach, vi } from "vitest"
import { catalog, type ServiceKind, scopedCompose, serviceDriver, tunnelFetch, tunnelOrigin } from "./index"

const id = crypto.randomUUID(),
  label = id.replaceAll("-", ""),
  namespace = "ik" + label
afterEach(() => vi.unstubAllGlobals())
it.each(Object.keys(catalog) as ServiceKind[])(
  "isolates every publication for %s or refuses the template",
  (kind) => {
    const compose = readFileSync(
      new URL("../../../templates/" + kind + "/compose.yaml", import.meta.url),
      "utf8",
    )
    if (catalog[kind].wholeMachine) {
      expect(() => scopedCompose(kind, 3, compose, namespace)).toThrow()
      expect(() => serviceDriver("test", id, kind, [], [3])).toThrow()
      return
    }
    const scoped = scopedCompose(kind, 3, compose, namespace)
    expect(scoped.startsWith("name: " + namespace + "-ikapp3\n")).toBe(true)
    expect(scoped.match(/^ +ports:\n(?: +-.+\n)+/gm)).toEqual([
      expect.stringMatching(/^    ports:\n      - "127\.0\.0\.1:10003:\d+"\n$/),
    ])
    expect(scoped).not.toMatch(/docker\.sock|network_mode: host|container_name:|privileged: true/)
  },
)
it("rejects a second mapping, unsafe slot and untrusted machine id", () => {
  const source = 'name: innkeep\n    ports:\n      - "5230:5230"\n      - "8000:8000"\n'
  expect(() => scopedCompose("memos", 1, source, namespace)).toThrow()
  expect(() => tunnelOrigin("example.org")).toThrow()
  for (const port of [-1, 0, 10000, 1.5]) expect(() => tunnelFetch(id, "test", "/", {}, port)).toThrow()
})
it("uses per-machine paths, refuses an offline server and never runs Boxd management", async () => {
  const fetcher = vi.fn(async (url: string, _init: RequestInit) =>
    url.endsWith("/facts")
      ? Response.json({ id: label, vcpu: 3, memory: 6024 })
      : Response.json({ success: true, stdout: "" }),
  )
  vi.stubGlobal("fetch", fetcher)
  const driver = serviceDriver("dummy", id, "memos", [], [1])
  const remote = "own-" + label
  await driver.install(
    remote,
    1,
    'name: innkeep\n    ports:\n      - "5230:5230"\n',
    "notes.example.com",
    "notes",
  )
  await driver.control(remote, 1, "remove")
  const calls = fetcher.mock.calls.map(([, init]) => init.body).join(" ")
  expect(calls).toContain("/home/innkeep/innkeep/ikapp1")
  expect(calls).toContain(namespace)
  expect(calls).not.toMatch(/prune|ufw|iptables|\/home\/boxd|daemon.json/)
  await expect(driver.destroy(remote)).rejects.toThrow()
  fetcher.mockRejectedValueOnce(Error("offline"))
  await expect(driver.gone(remote)).rejects.toThrow()
})
