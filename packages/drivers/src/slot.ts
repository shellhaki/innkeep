import { catalog, type ServiceKind } from "./catalog"

export function slotInfo(slot: number) {
  if (!Number.isSafeInteger(slot) || slot < 1 || slot > 9999) throw new Error("Invalid service slot")
  const project = "ikapp" + slot
  return { project, dir: "/home/boxd/innkeep/" + project, port: 10000 + slot }
}

export function scopedCompose(kind: ServiceKind, slot: number, compose: string) {
  const { project, port } = slotInfo(slot)
  const inside = catalog[kind].port
  const mapping = '"' + inside + ":" + inside + '"'
  if (!compose.startsWith("name: innkeep\n") || !compose.includes(mapping))
    throw new Error("Unexpected service template")
  return compose
    .replace("name: innkeep", "name: " + project)
    .replace(mapping, '"' + port + ":" + inside + '"')
}
