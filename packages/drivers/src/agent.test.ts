import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { firewall, launcher, setup, sshConfig, sshUnit, ttyUnit } from "./agent-scripts"
import { builds } from "./builds"

const dir = mkdtempSync(join(tmpdir(), "ik-agent-"))
afterAll(() => rmSync(dir, { recursive: true }))
// A stand-in for docker writes down what the launcher would run.
writeFileSync(dir + "/docker", `#!/bin/sh\nprintf '%s\\n' "$@" > ${dir}/ran\n`)
chmodSync(dir + "/docker", 0o755)
writeFileSync(dir + "/launcher", launcher.replace("PATH=/usr/bin:/bin", `PATH=${dir}:/usr/bin:/bin`))
function run(args: string[], env: Record<string, string> = {}) {
  rmSync(dir + "/ran", { force: true })
  const { status } = spawnSync("sh", [dir + "/launcher", ...args], { env, input: "" })
  return { status, ran: status ? undefined : readFileSync(dir + "/ran", "utf8").split("\n") }
}

it("opens only a listed agent, action and session, inside that agent's container", () => {
  const { ran } = run(["codex", "shell", "2"])
  expect(ran).toEqual(expect.arrayContaining(["exec", "1000:1000", "ika-codex", "shell-2", "bash; exec bash"]))
  expect(run(["codex", "onboard", "1"]).ran).toContain(builds.codex.commands.onboard + "; exec bash")
  for (const args of [
    [],
    ["codex"],
    ["codex", "shell"],
    ["codex", "shell", "7"],
    ["codex", "shell", "1", "extra"],
    ["codex", "id", "1"],
    ["codex; id", "shell", "1"],
    ["$(id)", "shell", "1"],
    ["../codex", "shell", "1"],
  ])
    expect(run(args).status).toBe(64)
})

it("refuses SSH without a terminal and never trusts arguments beside the forced command", () => {
  expect(run([], { SSH_CONNECTION: "x", SSH_ORIGINAL_COMMAND: "codex" }).status).toBe(64)
  expect(run(["codex", "shell", "1"], { SSH_CONNECTION: "x" }).status).toBe(64)
})

it("keeps the machine, passwords and forwarding out of reach", () => {
  for (const rule of [
    "PasswordAuthentication no",
    "PermitRootLogin no",
    "DisableForwarding yes",
    "ForceCommand /usr/local/bin/ik-agent",
    "AllowUsers agent",
  ])
    expect(sshConfig).toContain(rule)
  // Terminal traffic must never reach the system journal.
  expect(ttyUnit).toContain("StandardOutput=null")
  expect(firewall).toContain('iifname "docker0" drop')
  for (const { compose } of Object.values(builds))
    expect(JSON.stringify(compose)).not.toMatch(/docker\.sock|privileged":true|"ports"/)
})

it("comes back after the machine restarts", () => {
  // Boxd starts Docker after multi-user.target, so that target cannot start a unit that waits for Docker.
  for (const unit of [sshUnit, ttyUnit]) expect(unit).toContain("WantedBy=docker.service")
  // gVisor's default scratch file outlives a hard restart and then blocks the container.
  expect(setup).toContain("runsc install -- --overlay2=root:dir=/var/lib/ik-gvisor")
})
