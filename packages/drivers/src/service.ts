import { sharedNetwork, environmentScript, join, setupCommand, up } from "./project"
import { connector, tunnelOrigin } from "./connector"
import { slotInfo as boxdSlot, scopedCompose } from "./slot"
import { catalog, type ServiceKind } from "./catalog"
import { plainEmail } from "../../shared/names"
import { Boxd } from "@boxd-sh/sdk/web"

const launch = (home: string) => `cd ${home}/innkeep && (
  flock -n 9 || exit 0
  docker compose up -d > launch.log 2>&1
  echo $? > result
) 9>launch.lock </dev/null >/dev/null 2>&1 &`

export function safeRoute(
  r: {
    isDefault: boolean
    name: string | null
    port: number
    machineId: string
    auth: boolean
    authSetting: string
  },
  id: string,
  slots: number[],
) {
  if (r.isDefault && r.port !== 65534) return false
  if (r.auth && r.authSetting === "on") return true
  return (
    !r.isDefault &&
    !r.auth &&
    r.authSetting === "off" &&
    r.machineId === id &&
    slots.some((n) => boxdSlot(n).project === r.name && boxdSlot(n).port === r.port)
  )
}
function environment(host: string) {
  if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))
    throw new Error("Invalid address")
  return "ORIGIN=https://" + host + "\n"
}

export function serviceDriver(
  apiKey: string,
  serviceId: string,
  app: ServiceKind = "n8n",
  publicSlots: number[] = [],
  serverSlots?: number[],
) {
  const { port, path, ready, keepAwake } = catalog[app]
  if (serverSlots && catalog[app].wholeMachine) throw Error("Dedicated machine required")
  const boxd = serverSlots ? undefined : new Boxd({ apiKey })
  const machines = boxd?.machines ?? connector(serviceId, apiKey, serverSlots!)
  const home = serverSlots ? "/home/innkeep" : "/home/boxd"
  const slotInfo = (slot: number) => boxdSlot(slot, home)
  const namespace = serverSlots ? "ik" + serviceId.replaceAll("-", "") : undefined
  const name = "ik-" + serviceId.replaceAll("-", "").slice(0, 16)

  async function find() {
    const list = await machines.list({ region: "all", labels: { innkeep: serviceId } })
    if (list.unavailable.length || list.elsewhere.length || list.length > 1)
      throw new Error("Ambiguous inventory")
    const machine = list[0]
    if (
      machine &&
      (machine.labels.innkeep !== serviceId ||
        machine.name !== name ||
        machine.shared ||
        !machine.networking.isolated)
    )
      throw new Error("Unexpected service machine")
    return machine
  }

  async function owned(id: string) {
    const machine = await find()
    if (!machine || machine.id !== id) throw new Error("Service machine missing")
    return machine
  }

  async function privateProxy(id: string) {
    const routes = await machines.proxies.list(id)
    if (
      routes.length !== 1 ||
      !routes[0]?.isDefault ||
      !routes[0].auth ||
      routes[0].authSetting !== "on" ||
      routes[0].port !== port
    )
      throw new Error("Unsafe proxy")
  }

  async function routes(id: string) {
    const all = await machines.proxies.list(id)
    if (!all.some((r) => r.isDefault && r.port === 65534) || all.some((r) => !safeRoute(r, id, publicSlots)))
      throw new Error("Unsafe route")
    return all
  }

  async function endpoint(id: string, slot: number) {
    const { project, port } = slotInfo(slot)
    const route = (await routes(id)).find((r) => r.name === project)
    if (
      !route ||
      route.port !== port ||
      route.machineId !== id ||
      (serverSlots
        ? "https://" + route.domain !== tunnelOrigin(serviceId)
        : !/^[-a-z0-9.]+\.boxd\.sh$/.test(route.domain))
    )
      throw new Error("Missing private proxy")
    return "https://" + route.domain
  }

  async function gone(id: string) {
    const list = await machines.list({ region: "all" })
    if (list.unavailable.length || list.elsewhere.length) throw new Error("Incomplete inventory")
    return !list.some((item) => item.id === id)
  }

  return {
    gone,
    owned,
    async resize(id: string, vcpu: number, fits: () => Promise<boolean>) {
      const machine = await owned(id)
      const stopped = machine.status === "stopped"
      if (machine.resources.vcpu === vcpu) return stopped ? "stopped" : "running"
      if (machine.resources.vcpu > vcpu && !(await fits())) throw new Error("Insufficient memory")
      if (machine.status === "suspended") await machines.resume(id)
      if (machine.status === "hibernated") await machines.wake(id)
      if (!stopped && machine.status !== "running")
        await machines.waitUntilReady(id, { timeout: 60000, pollInterval: 3000 })
      const result = await machines.resize(id, { vcpu }).catch((error: unknown) => {
        if (error instanceof Error && /quota|ceiling|plan|resource.exhausted|size limit/i.test(error.message))
          throw new Error("Resize quota")
        throw error
      })
      if (result.vcpu !== vcpu) throw new Error("Unexpected size")
      return result.rebooted ? "running" : "stopped"
    },
    async resized(id: string, vcpu: number) {
      const machine = await owned(id)
      if (machine.resources.vcpu !== vcpu) throw new Error("Unexpected size")
      await machines.waitUntilReady(id, { timeout: 60000, pollInterval: 3000 })
    },
    /** Never wakes a machine: a command would, so only a running one is asked. */
    async logs(
      id: string,
      slot: number,
      source: "install" | "runtime",
    ): Promise<{ state: "ready" | "asleep" | "missing"; text?: string }> {
      const machine = await find()
      if (!machine || machine.id !== id) return { state: "missing" }
      if (machine.status !== "running") return { state: "asleep" }
      const { dir } = slotInfo(slot)
      const { success, stdout } = await machines.exec(id, {
        command: `cd ${dir} 2>/dev/null || exit 0
${
  source === "install"
    ? "tail -n 300 launch.log 2>/dev/null"
    : "timeout 10 docker compose logs --no-color --timestamps --tail 300 2>&1"
} | awk 'BEGIN {while ((getline line < ".env") > 0) {split(line, a, "="); if (a[1] != "ORIGIN" && a[1] != "HOST" && length(a[2]) >= 32) keys[a[2]]=1}} {for (k in keys) gsub(k, "[redacted]"); print}' | tail -c 131072
exit 0`,
      })
      if (!success) throw new Error("Logs unavailable")
      return { state: "ready", text: stdout }
    },
    async policy(id: string, always: boolean) {
      if (serverSlots) return
      await owned(id)
      if (!always) await machines.setIdleIgnoreOutbound(id, true)
      await machines.setAutoHibernateTimeout(id, always ? 0 : 900)
    },
    async password(id: string, slot: number) {
      const admin = catalog[app].admin
      if (!admin || (await owned(id)).status !== "running") return null
      const { success, stdout } = await machines.exec(id, {
        command: `cd ${slotInfo(slot).dir} && sed -n 's/^${admin.password}=//p' .env`,
      })
      return success && /^[a-f0-9]{64}$/.test(stdout.trim()) ? (admin.prefix ?? "") + stdout.trim() : null
    },
    async publish(id: string, slot: number) {
      if (catalog[app].access === "owner") throw new Error("Private service")
      if (catalog[app].probe && !(await this.configured(id, slot))) throw new Error("Setup incomplete")
      await owned(id)
      await endpoint(id, slot)
      await machines.proxies.setAuth(id, "off", { name: slotInfo(slot).project })
    },
    async configured(id: string, slot: number) {
      const { probe } = catalog[app]
      if (!probe) return false
      const machine = await owned(id)
      if (machine.status !== "running") return false
      return (
        await machines.exec(id, {
          command: `cd ${slotInfo(slot).dir} && (
${setupCommand(app, namespace)}
)`,
        })
      ).success
    },
    async address(id: string, slot: number, host: string) {
      await owned(id)
      await endpoint(id, slot)
      const { dir } = slotInfo(slot)
      await machines.files.upload(id, dir + "/origin", environment(host))
      if (
        !(
          await machines.exec(id, {
            command: `set -e
cd ${dir}
${environmentScript(app)}
if test -s alias; then ${sharedNetwork(namespace)}; fi
${catalog[app].prepare}
docker compose up -d
${join(app, namespace)}`,
          })
        ).success
      )
        throw new Error("Address update failed")
    },
    async install(
      id: string,
      slot: number,
      compose: string,
      host?: string,
      alias: string = app,
      owner?: string,
    ) {
      const { dir, project, port } = slotInfo(slot)
      await owned(id)
      const all = await routes(id)
      if (!all.some((r) => r.name === project))
        await machines.proxies.create(id, project, port, { auth: "on" })
      const origin = await endpoint(id, slot)
      if (!(await machines.exec(id, { command: ["mkdir", "-p", dir] })).success)
        throw new Error("Setup failed")
      await machines.files.upload(id, dir + "/compose.yaml", scopedCompose(app, slot, compose, namespace))
      await machines.files.upload(id, dir + "/origin", host ? environment(host) : "ORIGIN=" + origin + "\n")
      await machines.files.upload(id, dir + "/alias", alias)
      if (owner && plainEmail.test(owner)) await machines.files.upload(id, dir + "/owner", owner)
      const command = `cd ${dir} && (
  flock -n 9 || exit 0
  rm -f result
  ( ${up(app, namespace)}
  ) > launch.log 2>&1
  echo $? > result
) 9>launch.lock </dev/null >/dev/null 2>&1 &`
      if (!(await machines.exec(id, { command })).success) throw new Error("Launch failed")
    },
    async control(
      id: string,
      slot: number,
      action: "start" | "stop" | "restart" | "remove",
      alias: string = app,
    ) {
      await owned(id)
      const { dir, project } = slotInfo(slot)
      if (action === "remove") {
        const proxy = (await machines.proxies.list(id)).find((r) => r.name === project)
        if (proxy) await machines.proxies.delete(id, project)
        const command = `set -e
if test -f ${dir}/compose.yaml; then
 cd ${dir}
 flock -w 3 launch.lock docker compose down --volumes
fi
${catalog[app].dispose}
rm -rf -- ${dir}`
        if (!(await machines.exec(id, { command })).success) throw new Error("Removal failed")
        return
      }
      if (action !== "stop") {
        await endpoint(id, slot)
        await machines.files.upload(id, dir + "/alias", alias)
      }
      const command =
        action === "stop"
          ? ["docker", "compose", "--project-directory", dir, "stop"]
          : `set -e
cd ${dir}
${sharedNetwork(namespace)}
${catalog[app].prepare ? catalog[app].prepare + "\ndocker compose up --no-start" : ""}
docker compose ${action}
${join(app, namespace)}`
      if (!(await machines.exec(id, { command })).success) throw new Error("Service command failed")
    },
    async checkSlot(id: string, slot: number) {
      await owned(id)
      const origin = await endpoint(id, slot)
      const dir = slotInfo(slot).dir
      const url = "http://127.0.0.1:" + slotInfo(slot).port + path
      const result = await machines.exec(id, {
        command: `cd ${dir} || exit 1
if test -f initialized; then test "$(cat result)" = 0 || exit 1; fi
${"answers" in catalog[app].health ? `curl -sS -o /dev/null -w "%{http_code}" --max-time 5 ${url}` : `curl -fsS --max-time 3 ${url}`}`,
      })
      if (!result.success || !ready(result.stdout)) throw new Error("Not ready")
      return origin
    },
    async allocate(size?: { vcpu: number; region: string }) {
      const existing = await find()
      if (existing) return existing.id
      if (!boxd) throw Error("Cannot allocate server")
      const limit = await boxd.orgs.getMachineLimit()
      if (limit.vmCount >= limit.maxVms) throw new Error("Machine limit reached")
      const machine = await machines.create({
        name,
        isolated: true,
        shared: false,
        labels: { innkeep: serviceId },
        ...(size ? { region: size.region === "New York" ? "nyc" : "fra" } : {}),
        config: {
          ...(size ? { vcpu: size.vcpu } : {}),
          autoSuspendTimeout: 0,
          idleIgnoreOutbound: !keepAwake,
        },
        deleteAfter: 3600,
      })
      return machine.id
    },
    async secure(id: string, empty = false) {
      await owned(id)
      // Workers Free allows 50 requests per invocation, so poll slowly.
      await machines.waitUntilReady(id, { timeout: 60_000, pollInterval: 3000 })
      await machines.setAutoHibernateTimeout(id, 0)
      await machines.proxies.setAuth(id, "on")
      await machines.proxies.setPort(id, empty ? 65534 : port)
      if (empty) {
        await routes(id)
        return
      }
      await privateProxy(id)
    },
    async start(id: string, compose: string) {
      const machine = await owned(id)
      await privateProxy(id)
      const origin = new URL(machine.access.url)
      if (origin.protocol !== "https:" || !origin.hostname.endsWith(".boxd.sh"))
        throw new Error("Unexpected origin")
      const dir = await machines.exec(id, { command: ["mkdir", "-p", home + "/innkeep"] })
      if (!dir.success) throw new Error("Setup failed")
      await machines.files.upload(id, home + "/innkeep/compose.yaml", compose)
      await machines.files.upload(id, home + "/innkeep/.env", "ORIGIN=" + origin.origin + "\n")
      const result = await machines.exec(id, { command: launch(home) })
      if (!result.success) throw new Error("Launch failed")
    },
    async healthy(id: string) {
      const machine = await owned(id)
      await privateProxy(id)
      const url = "http://127.0.0.1:" + port + path
      const result = await machines.exec(id, { command: ["curl", "-fsS", "--max-time", "3", url] })
      if (!result.success || !ready(result.stdout)) throw new Error("Not ready")
      return machine.access.url
    },
    async collector(id: string, endpoint: string, compose: string, source: string) {
      await owned(id)
      const path = home + "/innkeep/metrics"
      const init = await machines.exec(id, {
        command: `umask 077
mkdir -p ${home}/innkeep/metrics/config && cd ${home}/innkeep/metrics/config || exit 1
echo "COLLECTOR_USER=$(id -u):$(id -g)" > ../.env || exit 1
if [ ! -s token ]; then openssl rand -hex 32 > token || exit 1; fi
tr -d '\n' < token | sha256sum`,
      })
      const hash = init.stdout.split(" ")[0]
      if (!init.success || !hash || !/^[0-9a-f]{64}$/.test(hash)) throw new Error("Collector setup failed")
      await machines.files.upload(id, path + "/config/endpoint", endpoint)
      await machines.files.upload(id, path + "/config/main.mjs", source)
      await machines.files.upload(id, path + "/compose.yaml", compose)
      const result = await machines.exec(id, {
        command:
          "cd " +
          home +
          "/innkeep/metrics && (flock -n 9 && docker compose up -d) 9>launch.lock </dev/null >launch.log 2>&1 &",
      })
      if (!result.success) throw new Error("Collector launch failed")
      return hash
    },
    async retain(id: string) {
      await owned(id)
      if (!keepAwake) {
        await machines.setIdleIgnoreOutbound(id, true)
        await machines.setAutoHibernateTimeout(id, 900)
      }
      await machines.setDeleteAfter(id, 0)
    },
    async destroy(id: string) {
      if (await gone(id)) return
      await owned(id)
      await machines.delete(id)
      if (await find()) throw new Error("Deletion pending")
    },
    async cleanup() {
      const machine = await find()
      if (!machine) return
      await machines.delete(machine.id)
      if (await find()) throw new Error("Deletion pending")
    },
  }
}