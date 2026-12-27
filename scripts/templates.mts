import { mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { catalog, type ServiceKind } from "../packages/drivers/src/catalog"
import { scopedCompose } from "../packages/drivers/src/slot"
import { up, offlineCompose, setupCommand } from "../packages/drivers/src/project"
import { httpSetup, kumaSetup } from "../apps/api/src/setup"

export type Admin = {
  origin: string
  password: string
  email: string
  post: (path: string, data: object) => Promise<void>
}
const arg = process.argv[2]
if (arg && arg !== "untested" && !Object.hasOwn(catalog, arg)) throw Error("Unknown app")
// Untested apps only get a start check, and only when named or with APP=untested.
const all = Object.keys(catalog) as ServiceKind[]
const untested = (k: ServiceKind) => catalog[k].access === "owner"
// An app that controls Docker would change this computer, so it is only tested on a throwaway machine.
if (arg && arg !== "untested" && catalog[arg as ServiceKind].wholeMachine) throw Error("Test this app on a throwaway machine. See docs/dokploy.md")
const kinds = arg === "untested" ? all.filter(untested) : arg ? [arg as ServiceKind] : all.filter((k) => !untested(k) && !catalog[k].wholeMachine)
const failed: string[] = []
const run = "ikt" + crypto.randomUUID().replaceAll("-", "")
const network = run + "net"
let interrupted = false
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    interrupted = true
  })
function docker(...args: string[]) {
  return execFileSync("docker", args, { encoding: "utf8", timeout: 30000 }).trim()
}
async function until(check: () => Promise<boolean>, seconds = 120) {
  for (let i = 0; i < seconds && !interrupted; i++) {
    if (await check()) return
    await Bun.sleep(1000)
  }
  throw Error(interrupted ? "Interrupted" : "Deadline exceeded")
}
async function test(kind: ServiceKind) {
  console.log(kind)
  const app = catalog[kind],
    project = run + kind,
    alias = "web-" + kind
  const web = app.relay ? "relay 8080" : kind + " " + app.port
  const cwd = mkdtempSync(tmpdir() + "/" + project)
  const compose = scopedCompose(kind, 1, readFileSync("templates/" + kind + "/compose.yaml", "utf8"))
    .replace("name: ikapp1", "name: " + project)
    .replace('"10001:', '"127.0.0.1::')
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DOCKER_HOST: process.env.DOCKER_HOST,
    DOCKER_CONTEXT: process.env.DOCKER_CONTEXT,
  }
  function shell(command: string, optional = false) {
    const result = Bun.spawnSync(["sh", "-ec", command], {
      cwd,
      env,
      stdout: "pipe",
      stderr: "pipe",
      timeout: command.includes("docker compose up") ? 900000 : 300000,
    })
    if (!result.success && !optional) throw Error("Project command failed for " + kind)
    return result.success ? result.stdout.toString().trim() : null
  }
  const filter = "label=com.docker.compose.project=" + project
  function empty() {
    assert(!docker("ps", "-aq", "--filter", filter))
    assert(!docker("volume", "ls", "-q", "--filter", filter))
    assert(!docker("network", "ls", "-q", "--filter", filter))
  }
  empty()
  writeFileSync(cwd + "/compose.yaml", compose)
  const initialOrigin = kind === "vaultwarden" ? "https://vault.test" : "http://localhost:" + app.port
  writeFileSync(cwd + "/origin", "ORIGIN=" + initialOrigin + "\n")
  writeFileSync(cwd + "/alias", alias)
  if (app.admin?.email) writeFileSync(cwd + "/owner", "first.owner+test@example.org")
  const rotate = app.initialize
  const launch = up(kind).replaceAll("innkeep", network)
  try {
    // Pause at first boot to exercise the closed gate before automatic rotation.
    shell(launch.replace(rotate, ""))
    let origin = "http://" + shell("docker compose port " + web)
    const health = async () => {
      const r = await fetch(origin + app.path, {
        signal: AbortSignal.timeout(3000),
        // The first redirect points at the public address, which does not exist here.
        redirect: untested(kind) ? "manual" : "follow",
      }).catch(() => null)
      return !!r && ("answers" in app.health ? app.ready(String(r.status)) : r.ok && app.ready(await r.text()))
    }
    // Envi has no tables or users file yet, so its API answers only after the rotation step.
    if (kind !== "envi") await until(health, untested(kind) ? 420 : 120)
    if (untested(kind)) {
      await Bun.sleep(15000)
      assert(await health(), "Stopped answering")
      const ids = shell("docker compose ps -q --status running")!.split("\n")
      assert.equal(ids.length, Object.keys(Bun.YAML.parse(compose).services).length, "A container stopped")
      const page = await fetch(origin + app.path, { redirect: "manual" })
      console.log(page.status, docker("stats", "--no-stream", "--format", "{{.MemUsage}}", ...ids).replaceAll("\n", ", "))
      return
    }
    const probe = async () => {
      const rule = app.setup
      if (rule === "machine") return shell(setupCommand(kind).replaceAll("innkeep", network), true) !== null
      if (rule === "socket")
        return kumaSetup(
          new WebSocket(origin.replace("http", "ws") + "/socket.io/?EIO=4&transport=websocket"),
        )
      return httpSetup(rule, origin, new Headers())
    }
    assert.equal(await probe(), false)
    const password = crypto.randomUUID() + "Aa5"
    const email = "owner@example.org"
    const post = async (path: string, data: object) => {
      const r = await fetch(origin + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      assert(r.ok, path + " returned " + r.status)
    }
    if (rotate) shell(rotate)
    else {
      const create = (await import("../templates/" + kind + "/admin.mts")).default
      await create({ origin, password, email, post })
    }
    await until(probe, 25)
    const file = cwd + "/.env"
    assert.equal(statSync(file).mode & 0o777, 0o600)
    const fingerprint = () => new Bun.CryptoHasher("sha256").update(readFileSync(file)).digest("hex")
    const before = fingerprint()
    const secrets = readFileSync(file, "utf8")
      .split("\n")
      .filter((s) => s && !/^(ORIGIN|HOST|ADMIN_EMAIL)=|^\w+_(32|B64)=/.test(s))
    assert.equal(secrets.length, app.secrets.length)
    const logs = shell("docker compose logs --no-color")!
    for (const entry of secrets) {
      const value = entry.split("=")[1]!
      assert(/^[a-f0-9]{64}$/.test(value) && !logs.includes(value), "Invalid or logged secret")
    }
    shell("docker compose stop")
    assert.equal(shell("docker compose ps -q"), "")
    shell("docker compose start && docker compose restart")
    assert.equal(fingerprint(), before)
    writeFileSync(cwd + "/origin", "ORIGIN=https://example.test\n")
    shell(launch)
    writeFileSync(cwd + "/origin", "ORIGIN=" + initialOrigin + "\n")
    shell(launch)
    origin = "http://" + shell("docker compose port " + web)
    await until(health)
    assert(await probe())
    assert.equal(fingerprint(), before)
    const ids = shell("docker compose ps -q")!.split("\n")
    const stats = docker("stats", "--no-stream", "--format", "{{.MemUsage}}", ...ids)
    const memory = Math.ceil(
      stats
        .split("\n")
        .reduce((sum, line) => sum + parseFloat(line) * (line.split(" ")[0].endsWith("GiB") ? 1024 : 1), 0),
    )
    console.log(memory + " MiB")
    if (app.memory) assert(memory < app.memory * 1.5 + 12, "Increase memory estimate")
    const services = Object.keys(Bun.YAML.parse(compose).services)
    assert.equal(ids.length, services.length)
    const helpers = services.filter((k) => k !== kind)
    for (const helper of helpers)
      assert(
        !docker(
          "inspect",
          "--format",
          "{{json .NetworkSettings.Networks}}",
          shell("docker compose ps -q " + helper)!,
        ).includes(network),
      )
    const busybox = "busybox:1@sha256:a46257e06c82ad85242d0d38077d0a52d9896389ca60a1a59d3463db586e5fa4"
    docker(
      "run",
      "--rm",
      "--network",
      network,
      busybox,
      "sh",
      "-ec",
      "wget -T 5 -qO /dev/null http://" +
        alias +
        ":" +
        app.port +
        // Relay paths such as /_api exist only on the public address.
        (app.path.startsWith("/_") ? "/" : app.path) +
        "; " +
        helpers.map((k) => "! nslookup " + k).join("; "),
    )
    if (app.previousImage) {
      writeFileSync(cwd + "/offline.yaml", offlineCompose(kind))
      shell("docker compose -f compose.yaml -f offline.yaml up --pull never -d")
      const trial = shell("docker compose ps -q " + kind)!
      assert.equal(docker("inspect", "--format", "{{.HostConfig.NetworkMode}}", trial), "none")
      assert.equal(docker("port", trial), "")
    }
  } finally {
    try {
      shell("docker compose down --volumes")
      empty()
    } finally {
      rmSync(cwd, { recursive: true })
    }
  }
}
const endpoint =
  process.env.DOCKER_HOST || docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}")
assert(endpoint.startsWith("unix://"), "Use local Docker")
const id = docker("network", "create", network)
try {
  for (const kind of kinds) {
    if (interrupted) throw Error("Interrupted")
    if (arg !== "untested") await test(kind)
    else
      await test(kind).catch((error) => {
        failed.push(kind)
        console.log("FAILED", kind, error instanceof Error ? error.message : "")
      })
  }
} finally {
  docker("network", "rm", id)
}
if (failed.length) throw Error("Did not start: " + failed.join(", "))
