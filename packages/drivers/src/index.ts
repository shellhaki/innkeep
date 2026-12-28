import { Boxd } from "@boxd-sh/sdk/web"

export async function listMachines(apiKey: string) {
  const client = new Boxd({ apiKey })
  const machines = await client.machines.list({ region: "all" })
  if (machines.unavailable.length || machines.elsewhere.some((region) => region.count > 0)) {
    throw new Error("Incomplete inventory")
  }
  return machines.map(({ id, name, status, region, networking }) => ({
    id,
    name,
    status,
    region,
    isolated: networking.isolated,
  }))
}
export { serviceDriver } from "./service"
export { upgradeDriver, type UpgradeTarget } from "./upgrade"
export { catalog, type ServiceKind } from "./catalog"

export async function boxdIdentity(apiKey: string) {
  const { userId } = await new Boxd({ apiKey }).account.get()
  if (!userId) throw new Error("Boxd account unavailable")
  return userId
}
export { classify, failures, terminal, type Failure } from "./errors"
export { scopedCompose } from "./slot"
export {agentDriver} from "./agent"
export { facts, tunnelOrigin, tunnelFetch } from "./connector"
