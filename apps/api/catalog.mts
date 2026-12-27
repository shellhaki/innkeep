import { unlinkSync, readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { z } from "zod"

const categories = [
  "Automation and AI",
  "Developer tools",
  "Monitoring and analytics",
  "Security and networking",
  "Productivity and docs",
  "Files and documents",
  "Media",
  "Business and finance",
  "Communication and publishing",
  "Personal utilities",
]
const word = z.string().regex(/^[a-z][a-z0-9-]*$/)
// Any release tag with a number in it, so never latest or stable, and always the exact digest.
const image = z.string().regex(/^[a-z0-9./_-]+:(?=[^@]*\d)[\w.-]+@sha256:[a-f0-9]{64}$/)
const positive = z.number().int().positive()
const metadata = z.strictObject({
  title: z.string().min(1),
  description: z.string().min(1),
  label: word,
  icon: z.string().regex(/^[\w-]+\.(svg|png|webp)$/),
  category: z.enum(categories),
  keep_awake: z.boolean(),
  minimum_mb: positive,
  memory_mb: positive.nullable(),
  health_path: z.string().regex(/^\/[\w/.-]*$/),
  health: z.record(word, z.union([z.string(), z.boolean()])),
  setup: z.union([
    z.enum(["machine", "socket", "private"]),
    z.strictObject({
      path: z.string().startsWith("/"),
      pending: z.string().regex(/^[a-zA-Z.]+$/),
    }),
  ]),
  previous: image.optional(),
  secrets: z.array(z.string().regex(/^[A-Z][A-Z_0-9]*$/)).default([]),
  // Shorter forms of a secret for apps that need exactly 32 characters (_32) or 32 bytes in base64 (_B64).
  derived: z.array(z.string().regex(/^[A-Z][A-Z_0-9]*_(32|B64)$/)).default([]),
  // Serve through the machine's relay. Extra paths go to another container, with the path removed.
  relay: z.record(z.string().regex(/^\/_[a-z]+$/), z.string().regex(/^[a-z][a-z0-9-]*:\d+$/)).optional(),
  // Send these paths of the app's own address to another port, with the path kept.
  paths: z.record(z.string().regex(/^(\/[a-z]+)+$/), z.string().regex(/^[a-z][a-z0-9-]*:\d+$/)).default({}),
  // Send every address except the app's own to this container, for apps that host other sites.
  sites: z.string().regex(/^[a-z][a-z0-9-]*:\d+$/).optional(),
  // The app controls Docker on its machine, so nothing else may share it.
  whole_machine: z.boolean().default(false),
  // Shown when picking the app and on its page, such as a default sign-in to change.
  note: z.string().min(1).max(240).optional(),
  legacy: z.boolean().default(false),
  rewrite_origin: z.boolean().default(false),
  access: z.enum(["public", "owner"]).default("public"),
  admin: z.strictObject({ username: z.string().min(1), email: z.boolean().default(false), prefix: z.string().regex(/^[\w-]+$/).optional(), password: z.string() }).optional(),
})
// Allow only the Compose features used here. In particular no mounts outside the project.
const compose = z.strictObject({
  name: z.literal("innkeep"),
  volumes: z.record(word, z.null()).default({}),
  networks: z.record(word, z.strictObject({ external: z.literal(true), name: word.optional() })).optional(),
  services: z.record(
    word,
    z.strictObject({
      image,
      restart: z.literal("unless-stopped"),
      ports: z.array(z.string()).optional(),
      command: z.array(z.string()).optional(),
      entrypoint: z.array(z.string()).optional(),
      user: z.literal("0:0").optional(),
      init: z.boolean().optional(),
      environment: z.record(z.string(), z.string()).optional(),
      volumes: z.array(z.string().regex(/^([a-z][a-z0-9-]*:\/[\w/.-]+|(\/var\/run\/docker\.sock|\/etc\/dokploy[\w/.-]*|\/data\/coolify[\w/.-]*):\/[\w/.:-]+)$/)).default([]),
      container_name: word.optional(),
      networks: z.array(word).optional(),
      extra_hosts: z.tuple([z.literal("host.docker.internal:host-gateway")]).optional(),
      depends_on: z.record(word, z.strictObject({ condition: z.enum(["service_healthy", "service_started"]) })).optional(),
      healthcheck: z
        .strictObject({
          test: z.array(z.string()),
          interval: z.string(),
          timeout: z.string(),
          retries: positive,
        })
        .optional(),
    }),
  ),
})
const picker: Record<string, unknown> = {}
const client: Record<string, unknown> = {},
  server: Record<string, unknown> = {},
  helpers = new Set<string>(["relay"])
const whole: string[] = []
const imports = [],
  entries = []
for (const name of readdirSync("templates").sort()) {
  word.parse(name)
  const read = (file: string) => readFileSync("templates/" + name + "/" + file + ".yaml", "utf8")
  const m = metadata.parse(Bun.YAML.parse(read("template")))
  const raw = read("compose")
  const { services, volumes, networks } = compose.parse(Bun.YAML.parse(raw))
  const web = services[name]
  // Host access is only for an app that has the machine to itself.
  if (!m.whole_machine)
    assert(!raw.includes("docker.sock") && !networks && !/^\s+(container_name|networks|extra_hosts):|^\s+- "?\//m.test(raw))
  assert(web && raw.startsWith("name: innkeep\n"))
  const folder = "templates/" + name + "/"
  const icon = readFileSync(folder + m.icon)
  assert(icon.length > 0 && icon.length < 32768)
  const asset = "apps/web/public/" + m.icon
  if (process.argv.includes("--check")) assert(icon.equals(readFileSync(asset)))
  else writeFileSync(asset, icon)
  const local = m.setup === "machine" ? await import("../../" + folder + "setup.ts") : {}
  if (m.setup === "machine") assert(local.probe)
  assert((m.access === "owner") === (m.setup === "private"))
  // An owner-only app has no probe, so nothing has proved its account rules. It is served through the relay.
  assert.equal(!!m.admin?.email, raw.includes("${ADMIN_EMAIL:?}") || /\^ADMIN_EMAIL=/.test(local.initialize ?? ""))
  if (m.admin) assert((local.initialize || m.access === "owner") && m.secrets.includes(m.admin.password))
  assert(!services.relay && !raw.includes("configs:"))
  const relay = m.relay ?? (m.access === "owner" ? {} : null)
  for (const to of Object.values(relay ?? {})) assert(services[to.split(":")[0]])
  // Coolify starts its own proxy, so that name is not in the Compose file.
  if (m.sites) assert(relay && (services[m.sites.split(":")[0]!] || m.whole_machine))
  for (const to of Object.values(m.paths)) assert(relay && services[to.split(":")[0]!])
  if (relay) assert(raw.includes('\n    ports:\n      - "' + web.ports?.[0] + '"\n'))
  for (const key of m.derived) {
    assert(m.secrets.includes(key.replace(/_(32|B64)$/, "")) && raw.includes("${" + key + ":?}"))
  }
  assert(m.access === "owner" || existsSync(folder + "admin.mts") || local.initialize)
  assert(Object.keys(m.health).length === 1)
  assert(Object.values(services).flatMap((s) => s.ports ?? []).length === 1)
  assert(web.ports?.length === 1)
  const port = Number(web.ports?.[0]?.split(":")[0])
  assert(
    Number.isInteger(port) &&
      port > 0 &&
      port <= 65535 &&
      web.ports[0] === port + ":" + port &&
      raw.includes('"' + port + ":" + port + '"'),
  )
  for (const [key, s] of Object.entries(services)) {
    if (key !== name) helpers.add(key)
    for (const mount of s.volumes) if (!mount.startsWith("/")) assert(Object.hasOwn(volumes, mount.split(":")[0]))
  }
  assert(m.secrets.every((key) => raw.includes("${" + key + ":?}") || m.derived.some((d) => d.startsWith(key + "_")) || local.initialize?.includes(key)))
  if (m.legacy) assert(!m.secrets.length && Object.keys(services).length === 1)
  if (m.previous)
    assert(
      Object.keys(services).length === 1 &&
        Object.keys(volumes).join() === "data" &&
        web.volumes.length === 1 &&
        m.previous !== web.image,
    )
  const version = (image: string) => image.split("@")[0].split(":")[1].replace(/^version-/, "")
  picker[name] = {
    category: m.category,
    use: m.description,
    icon: m.icon,
    beta: !["n8n", "memos", "uptime-kuma"].includes(name),
    ...(m.access === "owner" ? { untested: true } : {}),
    ...(m.note ? { note: m.note } : {}),
  }
  if (m.whole_machine) whole.push(name)
  client[name] = {
    title: m.title,
    version: version(web.image),
    previous: m.previous ? version(m.previous) : "",
    port,
    memory: m.memory_mb,
    minimum: m.minimum_mb,
    keepAwake: m.keep_awake,
  }
  server[name] = {
    name,
    label: m.label,
    legacy: m.legacy,
    access: m.access,
    admin: m.admin ?? null,
    prepare: local.prepare ?? "",
    dispose: local.dispose ?? "",
    sites: m.sites ?? "",
    paths: m.paths,
    wholeMachine: m.whole_machine,
    probe: local.probe ?? "",
    initialize: local.initialize ?? "",
    finalize: local.finalize ?? "",
    path: m.health_path,
    health: m.health,
    setup: m.setup,
    secrets: m.secrets,
    derived: m.derived,
    relay,
    rewriteOrigin: m.rewrite_origin,
    previousImage: m.previous ?? "",
    targetImage: web.image,
  }
  const id = "app" + imports.length
  imports.push("import " + id + ' from "../../../templates/' + name + '/compose.yaml"')
  entries.push(JSON.stringify(name) + ": " + id)
}
function emit(file: string, body: string) {
  const result = "// Generated by bun run apps/api/catalog.mts\n" + body + "\n"
  if (process.argv.includes("--check")) assert(readFileSync(file, "utf8") === result, "Regenerate " + file)
  else writeFileSync(file, result)
}
const json = JSON.stringify(picker)
const filename = "catalog-" + new Bun.CryptoHasher("sha256").update(json).digest("hex").slice(0, 16) + ".json"
const path = "apps/web/public/" + filename
if (process.argv.includes("--check")) assert(readFileSync(path, "utf8") === json)
else {
  for (const file of readdirSync("apps/web/public"))
    if (/^catalog-[a-f0-9]{16}\.json$/.test(file) && file !== filename) unlinkSync("apps/web/public/" + file)
  writeFileSync(path, json)
}
emit(
  "packages/shared/catalog.ts",
  "export const catalog = " +
    JSON.stringify(client, null, 2) +
    "\nexport const helpers = " +
    JSON.stringify([...helpers]) +
    "\n/** Apps that control Docker and cannot share a machine. */\nexport const wholeMachine: readonly string[] = " + JSON.stringify(whole) + "\nexport const pickerUrl = " + JSON.stringify("/" + filename),
)
emit(
  "packages/drivers/src/releases.ts",
  "export const releases = " + JSON.stringify(server, null, 2) + " as const",
)
emit(
  "apps/api/src/templates.ts",
  imports.join("\n") + "\n\nexport const templates = { " + entries.join(", ") + " }",
)

const agentMeta = z.strictObject({
  title: z.string().min(1), maker: z.string().min(1), icon: z.enum(["icon.svg", "icon.png"]),
  description: z.string().min(1), note: z.string().min(1), terms: z.url({ protocol: /^https$/ }),
  version: z.string().regex(/^\d+\.\d+\.\d+[\w./-]*$/),
  runtime: z.enum(["runsc", "runc"]), memory: positive.nullable(), minimum: positive, enabled: z.boolean(),
})
const command = z.string().regex(/^[a-z][a-z0-9-]*( [a-z0-9-]+)*$/)
const agents: Record<string, unknown> = {}, builds: Record<string, unknown> = {}
for (const kind of readdirSync("agents").sort()) {
  word.max(32).parse(kind)
  const read = (file: string) => readFileSync("agents/" + kind + "/" + file, "utf8")
  const meta = agentMeta.parse(JSON.parse(read("agent.json")))
  const icon = readFileSync("agents/" + kind + "/" + meta.icon)
  assert(icon.length > 0 && icon.length < 32768)
  const asset = "agent-" + kind + meta.icon.slice(4)
  if (process.argv.includes("--check")) assert(icon.equals(readFileSync("apps/web/public/" + asset)))
  else writeFileSync("apps/web/public/" + asset, icon)
  const commands = z.strictObject({onboard: command, start: command, health: command, version: command,
    background: command.nullable()}).parse(JSON.parse(read("commands.json")))
  const dockerfile = read("Dockerfile")
  assert(/^FROM [\w./:-]+@sha256:[a-f0-9]{64}$/m.test(dockerfile) && dockerfile.includes(meta.version))
  const service = z.strictObject({
    image: z.literal("ika-" + kind + ":" + meta.version),
    build: z.strictObject({context:z.literal("."), dockerfile:z.literal("Dockerfile"),
      args:z.strictObject({AGENT_VERSION:z.literal(meta.version)}).optional()}),
    restart:z.literal("unless-stopped"), init:z.literal(true), user:z.literal("1000:1000"),
    network_mode:z.literal("bridge"), cap_drop:z.tuple([z.literal("ALL")]),
    security_opt:z.tuple([z.literal("no-new-privileges:true")]),
    volumes:z.tuple([z.literal("agent_home:/home/agent"),z.literal("workspace:/workspace")]),
    environment:z.record(z.string().regex(/^[A-Z_0-9]+$/),z.string().regex(/^[\w./:-]+$/)).optional(),
    command:z.array(z.string().regex(/^[\w./-]+$/)).optional(),
  })
  const project = z.strictObject({name:z.literal("innkeep"), services:z.strictObject({[kind]:service}),
    volumes:z.strictObject({agent_home:z.null(),workspace:z.null()})}).parse(Bun.YAML.parse(read("compose.yaml")))
  agents[kind] = {...meta, icon: asset}
  builds[kind] = {commands,dockerfile,compose:project}
}
emit("packages/shared/agents.ts","export const agents = "+JSON.stringify(agents,null,2)+" as const\nexport type AgentKind = keyof typeof agents")
emit("packages/drivers/src/builds.ts","export const builds = "+JSON.stringify(builds,null,2)+" as const")
