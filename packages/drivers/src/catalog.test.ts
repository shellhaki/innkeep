import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { readFile } from "node:fs/promises"
import { expect, it } from "vitest"
import { catalog } from "./catalog"
import { environmentScript } from "./project"
import { scopedCompose } from "./slot"

it.each(Object.values(catalog))("pins matching $name release, port and health settings", async app => {
  const folder = "templates/" + app.name + "/"
  const compose = await readFile(folder + "compose.yaml", "utf8")
  const metadata = await readFile(folder + "template.yaml", "utf8")
  if (app.previousImage) expect(app.previousImage).toMatch(/:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/)
  expect(app.targetImage).toMatch(/:(?=[^@]*\d)[\w.-]+@sha256:[0-9a-f]{64}$/)
  expect(app.previousImage).not.toBe(app.targetImage)
  expect(compose).toContain("image: " + app.targetImage)
  expect(compose).toContain(`"${app.port}:${app.port}"`)
  expect(app.targetImage).toMatch(new RegExp(":(version-)?" + app.version.replaceAll(".", "\\.") + "@"))
  expect(metadata).toContain("health_path: " + app.path)
  expect(metadata).toContain("keep_awake: " + app.keepAwake)
})

it("serves untested apps privately through a relay that hides the Boxd key", () => {
  const source = readFileSync("templates/miniflux/compose.yaml", "utf8")
  const compose = scopedCompose("miniflux", 7, source)
  expect(catalog.miniflux.access).toBe("owner")
  expect(compose).toContain('"10007:8080"')
  expect(compose).not.toContain('"8080:8080"')
  expect(compose).toContain("request_header @plain -Authorization")
  expect(compose).toContain("reverse_proxy miniflux:8080")
  expect(scopedCompose("memos", 7, readFileSync("templates/memos/compose.yaml", "utf8"))).not.toContain("relay")
  expect(["200", "302", "401"].every(catalog.miniflux.ready)).toBe(true)
  expect(["502", "000", ""].some(catalog.miniflux.ready)).toBe(false)
})

it("sends Dokploy's own address to its dashboard and every other address to Traefik", () => {
  const compose = scopedCompose("dokploy", 1, readFileSync("templates/dokploy/compose.yaml", "utf8"))
  const [sites, own] = compose.split("handle @site {")[1]!.split("route {")
  expect(compose).toContain("not header X-Forwarded-Host {env.HOST}")
  expect(sites).toContain("reverse_proxy traefik:80")
  expect(sites).toContain("header_up Host {http.request.header.X-Forwarded-Host}")
  expect(own).toContain("reverse_proxy dokploy:3000")
  expect(own).toContain("header_up Host {env.HOST}")
  // Traefik and the dashboard are reachable through the relay alone.
  expect(compose.match(/^ {4}ports:/gm)).toHaveLength(1)
  expect(compose).toContain('"10001:8080"')
})

it("sends Coolify's live updates and terminal to their own ports with the path kept", () => {
  const compose = scopedCompose("coolify", 1, readFileSync("templates/coolify/compose.yaml", "utf8"))
  const [sites, own] = compose.split("handle @site {")[1]!.split("route {")
  expect(sites).toContain("reverse_proxy coolify-proxy:80")
  expect(own).toMatch(/handle \/app\* \{\s+reverse_proxy coolify:6001/)
  expect(own).toMatch(/handle \/terminal\/ws\* \{\s+reverse_proxy coolify:6002/)
  expect(own).toMatch(/handle \{\s+reverse_proxy coolify:8080/)
  expect(own).not.toContain("strip_prefix")
  expect(compose.match(/^ {4}ports:/gm)).toHaveLength(1)
})

it("lets Coolify reach its machine with its own key and nothing else", () => {
  const written = [...catalog.coolify.prepare.matchAll(/echo ([A-Za-z0-9+/=]{40,})/g)].map(([, text]) => Buffer.from(text!, "base64").toString())
  const ssh = written.find(text => text.includes("ListenAddress"))!
  expect(ssh).toContain("ListenAddress ADDRESS")
  expect(ssh).toContain("PasswordAuthentication no")
  expect(ssh).toContain("PermitRootLogin prohibit-password")
  // Boxd starts Docker after multi-user.target, so that target cannot start a unit that waits for Docker.
  expect(written.find(text => text.includes("[Install]"))).toContain("WantedBy=docker.service")
  expect(readFileSync("templates/coolify/compose.yaml", "utf8")).toContain("file:///data/coolify/source/innkeep-upgrade.sh")
})

it("gives Docker access only to an app with a machine of its own", () => {
  for (const [kind, app] of Object.entries(catalog)) {
    const source = readFileSync("templates/" + kind + "/compose.yaml", "utf8")
    if (/docker\.sock|\/data\/coolify/.test(source)) expect(app.wholeMachine, kind).toBe(true)
    expect(!!app.prepare && !!app.dispose, kind).toBe(app.wholeMachine)
  }
})

it("keeps saved secrets and derives their short forms", () => {
  const cwd = mkdtempSync(tmpdir() + "/env")
  const run = (install: boolean) => {
    execFileSync("sh", ["-ec", environmentScript("infisical", install)], { cwd })
    return Object.fromEntries(readFileSync(cwd + "/.env", "utf8").trim().split("\n").map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1)]))
  }
  try {
    writeFileSync(cwd + "/origin", "ORIGIN=https://one.innkeep.tech\n")
    const first = run(true)
    expect(first.HOST).toBe("one.innkeep.tech")
    expect(first.APP_SECRET_32).toBe(first.APP_SECRET!.slice(0, 32))
    expect(Buffer.from(first.JWT_SECRET_B64!, "base64").toString()).toBe(first.JWT_SECRET!.slice(0, 32))
    writeFileSync(cwd + "/origin", "ORIGIN=https://two.innkeep.tech\n")
    expect(run(false)).toEqual({ ...first, ORIGIN: "https://two.innkeep.tech", HOST: "two.innkeep.tech" })
  } finally {
    rmSync(cwd, { recursive: true })
  }
})
