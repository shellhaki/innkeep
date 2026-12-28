import { createHash } from "node:crypto"
import { once } from "node:events"
import { createServer, request } from "node:http"
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawn, spawnSync, execFileSync } from "node:child_process"
import { it, expect } from "vitest"

it("requires a complete installer, checks the host before changing it and never changes Docker settings", () => {
  const script = readFileSync("apps/connector/connect.txt", "utf8")
  expect(script.trimEnd().endsWith('install_innkeep "$@"')).toBe(true)
  const preflight = script.slice(0, script.indexOf("mkdir -m755"))
  for (const text of [
    "x86_64",
    "22.04",
    "debian",
    "systemctl",
    "df -Pm",
    "/proc/net/tcp",
    "getent passwd",
    "docker context show",
  ])
    expect(preflight).toContain(text)
  expect(script).not.toMatch(
    /prune|ufw|iptables|After=docker|docker system|docker rm|docker volume|docker swarm/,
  )
  expect(script).toContain("--protocol http2")
  expect(script).toContain("sha256sum -c")
  const partial = script.slice(0, script.lastIndexOf("install_innkeep"))
  expect(spawnSync("sh", ["-n"], { input: script }).status).toBe(0)
  expect(spawnSync("sh", [], { input: partial }).status).toBe(0)
})

it("guards all connector endpoints, checks live Docker ownership and strips the bearer from HTTP and upgrades", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ik-"))
  const key = "b".repeat(64),
    id = "1".repeat(32),
    slot = 10001 + Math.floor(Math.random() * 9998)
  const label = "ik" + id + "-ikapp" + (slot - 10000)
  const socket = join(dir, "docker.sock")
  let owner = "other",
    seen: string | undefined
  const docker = createServer((_q, s) =>
    s.end(
      JSON.stringify([
        {
          Labels: { "com.docker.compose.project": owner },
          Ports: [{ IP: "127.0.0.1", Type: "tcp", PublicPort: slot }],
        },
      ]),
    ),
  )
  const app = createServer((q, s) => {
    seen = q.headers.authorization
    q.pipe(s)
  })
  app.on("upgrade", (q, s) => {
    seen = q.headers.authorization
    s.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n")
    s.pipe(s)
  })
  const source = execFileSync("bun", ["build", "apps/connector/main.ts", "--target=node"], {
    encoding: "utf8",
  })
    .replaceAll("/proc/stat", join(dir, "stat"))
    .replaceAll("/opt/innkeep/", dir + "/")
    .replaceAll("/var/run/docker.sock", socket)
    .replace('29771, "127.0.0.1"', '0, "127.0.0.1",()=>process.send(server.address().port)')
    .replace("https://innkeep.tech/metrics/", "http://127.0.0.1:1/metrics/")
  for (const [name, value] of Object.entries({
    stat: "cpu 1 2 3 4 5 6 7 8",
    id,
    metrics: "a".repeat(64),
    hash: createHash("sha256").update(key).digest("hex"),
    "connector.mjs": source,
  }))
    writeFileSync(join(dir, name), value)
  const child = spawn(process.execPath, [join(dir, "connector.mjs")], {
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  })
  try {
    const ready = once(child, "message")
    await Promise.all([
      once(docker.listen(socket), "listening"),
      once(app.listen(slot, "127.0.0.1"), "listening"),
    ])
    const [port] = await ready
    const base = "http://127.0.0.1:" + port
    for (const path of ["/exec", "/upload", "/facts", "/disconnect", "/"]) {
      expect(
        (await fetch(base + path, { method: "POST", headers: { Authorization: "Bearer " + "0".repeat(64) } }))
          .status,
      ).toBe(401)
    }
    const headers = { Authorization: "Bearer " + key, "X-Innkeep-Port": String(slot) }
    expect((await fetch(base, { headers })).status).toBe(403)
    owner = label
    for (const value of ["10000", "20000", "22", "10001.0", "29771"])
      expect((await fetch(base, { headers: { ...headers, "X-Innkeep-Port": value } })).status).toBe(403)
    const res = await fetch(base + "/exec", { headers, method: "POST", body: "stream" })
    expect(await res.text()).toBe("stream")
    expect(seen).toBeUndefined()
    expect(res.headers.get("cache-control")).toContain("no-transform")
    await fetch(base, { headers: { ...headers, "X-Innkeep-Authorization": "Basic app" } })
    expect(seen).toBe("Basic app")
    const req = request(base, { headers: { ...headers, Connection: "Upgrade", Upgrade: "websocket" } })
    const upgraded = once(req, "upgrade")
    req.end()
    const [, peer] = await upgraded
    expect(seen).toBeUndefined()
    peer.write("echo")
    const [reply] = await once(peer, "data")
    expect(reply.toString()).toBe("echo")
    peer.destroy()
  } finally {
    child.kill()
    app.closeAllConnections()
    docker.closeAllConnections()
    app.close()
    docker.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
