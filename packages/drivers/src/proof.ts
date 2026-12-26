import { Boxd, type Machines } from "@boxd-sh/sdk/web"

const source = "innkeep-proof"
const fork = "innkeep-copy"
const checkpoint = "before-change"
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 1000))

async function inventory(machines: Machines, org: string) {
  const list = await machines.list({ region: "all", org })
  if (list.unavailable.length || list.elsewhere.some(region => region.count > 0)) {
    throw new Error("Incomplete inventory")
  }
  return list
}

async function waitForCheckpoint(machines: Machines, id: string) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const points = await machines.checkpoints.list(id)
    const point = points.find(item => item.name === checkpoint)
    if (point?.status === "ready" && point.available) return
    if (point?.status === "failed") throw new Error("Checkpoint failed")
    await pause()
  }
  throw new Error("Checkpoint timed out")
}

async function cleanup(client: Boxd, org: string, run: string, baseline: Set<string>) {
  const { machines, orgs } = client
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const list = await inventory(machines, org)
      const owned = list.filter(machine =>
        !baseline.has(machine.id) && machine.org?.id === org && machine.labels.innkeep === run && [source, fork].includes(machine.name)
      )
      const restored = list.length === baseline.size && list.every(machine => baseline.has(machine.id))
      if (restored && attempt > 0) {
        const limit = await orgs.getMachineLimit(org)
        if (limit.orgId === org && limit.vmCount === baseline.size) return
      }
      if (attempt === 4) break
      await Promise.allSettled(owned.map(machine => machines.delete(machine.id)))
    } catch {
      if (attempt === 4) break
    }
    await pause()
  }
  throw new Error("Cleanup unverified")
}

export async function proveLifecycle(apiKey: string, expectedCount = 0) {
  const client = new Boxd({ apiKey })
  const { orgs, machines } = client
  const run = crypto.randomUUID()
  let stage = "account"
  let org = ""
  const baseline = new Set<string>()

  async function readyMachine(id: string, name: string) {
    if (baseline.has(id)) throw new Error("Existing machine refused")
    const machine = await machines.waitUntilReady(id)
    if (
      machine.id !== id ||
      machine.name !== name ||
      machine.org?.id !== org ||
      machine.labels.innkeep !== run ||
      !machine.networking.isolated
    ) throw new Error("Unexpected machine")
  }

  async function checkMarker(id: string, expected: string) {
    const result = await machines.exec(id, { command: ["cat", "/tmp/innkeep-proof"] })
    if (!result.success || result.stdout.trim() !== expected) throw new Error("Marker mismatch")
  }

  async function writeMarker(id: string, command: string, expected: string) {
    const result = await machines.exec(id, { command })
    if (!result.success) throw new Error("Write failed")
    await checkMarker(id, expected)
  }

  try {
    const limit = await orgs.getMachineLimit()
    if (!limit.orgId || limit.vmCount !== expectedCount || limit.maxVms - limit.vmCount < 2) throw new Error("Account refused")
    stage = "inventory"
    for (const machine of await inventory(machines, limit.orgId)) {
      if ([source, fork].includes(machine.name)) throw new Error("Name already in use")
      baseline.add(machine.id)
    }
    if (baseline.size !== expectedCount) throw new Error("Unexpected inventory")

    const options = { isolated: true, deleteAfter: 900, labels: { innkeep: run } }
    stage = "create"
    org = limit.orgId
    const original = await machines.create({ ...options, name: source, org })
    await readyMachine(original.id, source)
    stage = "seed"
    await writeMarker(original.id, "echo original > /tmp/innkeep-proof", "original")

    stage = "capacity"
    const current = await orgs.getMachineLimit(org)
    if (current.orgId !== org || current.vmCount !== baseline.size + 1 || current.maxVms <= current.vmCount) throw new Error("Account changed")
    stage = "fork"
    const copy = await machines.fork(original.id, { ...options, name: fork })
    await readyMachine(copy.id, fork)
    await checkMarker(copy.id, "original")

    stage = "checkpoint"
    await machines.checkpoints.create(original.id, checkpoint)
    await waitForCheckpoint(machines, original.id)
    stage = "mutate"
    await writeMarker(original.id, "echo changed > /tmp/innkeep-proof", "changed")
    await checkMarker(copy.id, "original")
    stage = "restore"
    await machines.checkpoints.restore(original.id, checkpoint)
    await readyMachine(original.id, source)
    await checkMarker(original.id, "original")
    stage = "complete"
  } catch {
    if (!org) return { stage, cleanup: "unneeded" }
  }

  try {
    await cleanup(client, org, run, baseline)
    return { stage, cleanup: "verified" }
  } catch {
    return { stage, cleanup: "unverified" }
  }
}
