import { ensureNetwork, join, offlineCompose } from "./project"
import { slotInfo } from "./slot"
import { Boxd } from "@boxd-sh/sdk/web"
import { catalog, type ServiceKind } from "./catalog"

const registries = [
  "auth.docker.io",
  "registry-1.docker.io",
  "production.cloudflare.docker.com",
  "production.cloudfront.docker.com",
  "docker-images-prod.6aa30f8b08e16409b46e0173d6de2f56.r2.cloudflarestorage.com",
]
const pause = `set -e
test -z "$(docker ps -q --filter status=paused)"
docker ps -q --filter status=running > .innkeep-pause
test -s .innkeep-pause
docker pause $(cat .innkeep-pause)`
const resume = `set -e
if test -f .innkeep-pause; then
  for id in $(cat .innkeep-pause); do
    if test "$(docker inspect -f '{{.State.Paused}}' "$id")" = true; then docker unpause "$id"; fi
  done
  rm .innkeep-pause
fi`
const denyForwarding = `sudo -n nft -f - <<'EOF'
add table inet innkeep_trial
add chain inet innkeep_trial forward { type filter hook forward priority -100; policy drop; }
EOF`
const denyOutput = `sudo -n nft -f - <<'EOF'
add table inet innkeep_trial
add chain inet innkeep_trial output { type filter hook output priority -100; policy drop; }
add rule inet innkeep_trial output oifname "lo" accept
add rule inet innkeep_trial output ct direction reply accept
EOF`
const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1100))

export type UpgradeTarget = {
  serviceId: string
  machineId: string
  upgradeId: string
  slot?: number
  alias?: string
}

export function upgradeDriver(apiKey: string, target: UpgradeTarget, kind: ServiceKind = "n8n") {
  const { name: app, port, path, ready, previousImage, targetImage } = catalog[kind]
  if (!previousImage) throw new Error("Unsupported upgrade")
  const slot = target.slot === undefined ? undefined : slotInfo(target.slot)
  const directory = slot?.dir ?? "/home/boxd/innkeep"
  const container = (slot?.project ?? "innkeep") + "-" + app + "-1"
  const probe = "curl -fsS --max-time 4 http://127.0.0.1:" + port + path
  const isolate = `set -e
if docker inspect innkeep-metrics-collector-1 >/dev/null 2>&1; then
  docker rm -f innkeep-metrics-collector-1
fi
rm -f /home/boxd/innkeep/metrics/config/token
if test "$(docker inspect -f '{{.State.Paused}}' ${container})" = true; then
  docker unpause ${container}
fi
docker compose stop -t 30 ${app}
docker update --restart=no ${container}
${
  slot
    ? `for sibling in $(docker ps -aq --filter label=com.docker.compose.project); do
  if test "$(docker inspect -f '{{.Name}}' "$sibling")" != "/${container}"; then
    docker update --restart=no "$sibling"
    docker rm -f "$sibling"
  fi
done`
    : ""
}
sudo -n systemctl restart docker`
  const pull = `(flock -n 9 || exit 0
docker compose -f candidate.yaml pull ${app} > pull.log 2>&1
echo $? > pull.result) 9>pull.lock </dev/null >/dev/null 2>&1 &`
  const { machines, orgs } = new Boxd({ apiKey })
  const { serviceId, machineId, upgradeId } = target
  if (!/^[0-9a-f-]{36}$/.test(upgradeId)) throw new Error("Invalid upgrade")
  const suffix = upgradeId.replaceAll("-", "").slice(0, 20)
  const checkpoint = "before-" + suffix
  const forkName = "trial-" + suffix

  async function live() {
    const machine = await machines.get(machineId)
    if (
      machine.networking.networks.length ||
      machine.id !== machineId ||
      machine.labels.innkeep !== serviceId ||
      machine.name !== "ik-" + serviceId.replaceAll("-", "").slice(0, 16) ||
      !machine.networking.isolated ||
      machine.shared
    )
      throw new Error("Unexpected live machine")
    return machineId
  }

  async function findFork() {
    const list = await machines.list({ region: "all", labels: { innkeep: upgradeId } })
    if (list.unavailable.length || list.elsewhere.length || list.length > 1) throw new Error("Ambiguous fork")
    const fork = list[0]
    if (
      fork &&
      (fork.networking.networks.length ||
        fork.id === machineId ||
        fork.name !== forkName ||
        fork.labels.innkeep !== upgradeId ||
        fork.labels.source !== serviceId ||
        !fork.networking.isolated ||
        fork.shared)
    )
      throw new Error("Unexpected fork")
    return fork?.id
  }

  async function trial() {
    const id = await findFork()
    if (!id) throw new Error("Missing fork")
    return id
  }

  async function run(id: string, command: string) {
    const result = await machines.exec(id, { command: "cd " + directory + " || exit 1\n" + command })
    if (!result.success) throw new Error("Machine operation failed")
    return result.stdout.trim()
  }

  async function check(id: string, image: string) {
    const actual = await run(id, `docker inspect -f '{{.Config.Image}}' ${container}`)
    const command =
      id === machineId
        ? probe.replace(":" + port + "/", ":" + (slot?.port ?? port) + "/")
        : `sudo -n nsenter -t "$(docker inspect -f '{{.State.Pid}}' ${container})" -n ${probe}`
    if (actual !== image || !ready(await run(id, command))) throw new Error("Not ready")
  }

  async function egress(id: string, allowed: string[]) {
    await machines.setEgressAllow(id, allowed)
    await wait()
    const active = (await machines.get(id)).egressAllow
    if (active.length !== allowed.length || !allowed.every((host) => active.includes(host)))
      throw new Error("Unsafe egress")
  }

  async function capacity() {
    const limit = await orgs.getMachineLimit()
    if (limit.vmCount >= limit.maxVms) throw new Error("Machine limit reached")
  }

  async function fork() {
    const id = await live()
    if (await findFork()) {
      await run(id, resume)
      return
    }
    await capacity()
    await run(id, resume)
    await check(id, previousImage)
    try {
      await run(id, pause)
      await machines.fork(id, {
        name: forkName,
        shared: false,
        isolated: true,
        deleteAfter: 90000,
        labels: { innkeep: upgradeId, source: serviceId },
      })
    } finally {
      await run(id, resume)
    }
  }

  async function prepare() {
    const id = await trial()
    await egress(id, registries)
    await machines.proxies.setAuth(id, "on")
    await machines.proxies.setPort(id, 65534)
    if (slot) {
      for (const route of await machines.proxies.list(id)) {
        if (route.name) await machines.proxies.delete(id, route.name)
      }
    }
    const routes = await machines.proxies.list(id)
    if (
      routes.length !== 1 ||
      !routes[0]?.isDefault ||
      !routes[0].auth ||
      routes[0].authSetting !== "on" ||
      routes[0].port !== 65534
    ) {
      throw new Error("Unexpected fork route")
    }
    await run(id, denyForwarding)
    await run(id, isolate)
    await run(id, "rm -f pull.result")
  }

  async function download(onFork: boolean, compose: string) {
    const id = onFork ? await trial() : await live()
    if (!compose.includes("image: " + targetImage)) throw new Error("Unexpected release")
    await machines.files.upload(id, directory + "/candidate.yaml", compose)
    await run(id, pull)
  }

  async function start(onFork: boolean) {
    const id = onFork ? await trial() : await live()
    await run(
      id,
      'test -f pull.result && test "$(cat pull.result)" = 0 && docker image inspect ' +
        targetImage +
        " >/dev/null",
    )
    if (onFork) {
      await egress(id, ["none"])
      await machines.files.upload(id, directory + "/offline.yaml", offlineCompose(kind))
      await run(id, denyOutput)
      await run(id, "docker compose -f candidate.yaml -f offline.yaml up --pull never -d " + app)
      await run(id, `test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' ${container})" = none`)
      return
    }
    if (slot && target.alias) await machines.files.upload(id, directory + "/alias", target.alias)
    await run(
      id,
      `set -e
${ensureNetwork}
cp candidate.yaml compose.yaml
docker compose up --pull never -d ${app}
${join(kind)}`,
    )
  }

  async function save() {
    const id = await live()
    if (slot) {
      await run(
        id,
        `set -e
test -f ${checkpoint}.tar && exit 0
umask 077
cp compose.yaml ${checkpoint}.yaml
data=$(docker volume inspect -f '{{.Mountpoint}}' ${slot.project}_data)
sudo -n tar -C "$data" -cpf - . > ${checkpoint}.tmp
mv ${checkpoint}.tmp ${checkpoint}.tar`,
      )
      return
    }
    const points = await machines.checkpoints.list(id)
    if (!points.some((point) => point.name === checkpoint)) await machines.checkpoints.create(id, checkpoint)
  }

  async function checkpointReady() {
    if (slot) {
      await run(await live(), `test -s ${checkpoint}.yaml && tar -tf ${checkpoint}.tar >/dev/null`)
      return
    }
    const points = await machines.checkpoints.list(await live())
    if (!points.some((p) => p.name === checkpoint && p.status === "ready" && p.available)) {
      throw new Error("Checkpoint unavailable")
    }
  }

  return {
    capacity,
    fork,
    prepare,
    download,
    start,
    save,
    checkpointReady,
    async resume() {
      await run(await live(), resume)
    },
    async verify(onFork: boolean) {
      await check(onFork ? await trial() : await live(), targetImage)
    },
    async stop() {
      const id = await live()
      await run(id, "docker compose stop -t 30 " + app + " && rm -f pull.result")
    },
    async validate() {
      await trial()
      await check(await live(), previousImage)
    },
    async restore(): Promise<void> {
      const id = await live()
      if (!slot) return void (await machines.checkpoints.restore(id, checkpoint))
      await run(
        id,
        `set -e
test -s ${checkpoint}.yaml
tar -tf ${checkpoint}.tar >/dev/null
docker compose down --volumes
cp ${checkpoint}.yaml compose.yaml
docker compose create --pull never
data=$(docker volume inspect -f '{{.Mountpoint}}' ${slot.project}_data)
sudo -n tar -C "$data" -xpf ${checkpoint}.tar`,
      )
    },
    async restart() {
      await run(
        await live(),
        `set -e
${ensureNetwork}
docker compose up --pull never -d ${app}
${join(kind)}`,
      )
    },
    async verifyRecovery() {
      await check(await live(), previousImage)
    },
    async destroy() {
      const id = await findFork()
      if (id) await machines.delete(id)
      if (await findFork()) throw new Error("Fork deletion pending")
    },
  }
}
