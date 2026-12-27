import { Boxd } from "@boxd-sh/sdk/web"

export async function listMachines(apiKey: string) {
  const client = new Boxd({ apiKey })
  const machines = await client.machines.list({ region: "all" })
  if (machines.unavailable.length || machines.elsewhere.some(region => region.count > 0)) {
    throw new Error("Incomplete inventory")
  }
  return machines.map(({ id, name, status, region, networking }) => ({
    id, name, status, region, isolated: networking.isolated,
  }))
}
export { serviceDriver } from "./service"
export { upgradeDriver, type UpgradeTarget } from "./upgrade"
export { catalog, type ServiceKind } from "./catalog"
