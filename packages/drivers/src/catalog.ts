import { catalog as cards } from "../../shared/catalog"
import { releases } from "./releases"

export type ServiceKind = keyof typeof releases
function release(kind: ServiceKind) {
  const r = releases[kind]
  const [key, value] = Object.entries(r.health)[0]!
  return {
    ...cards[kind],
    ...r,
    access: r.access as "owner" | "public",
    ready: (body: string) => (key === "text" ? body.trim() === value : JSON.parse(body)[key] === value),
  }
}
export const catalog = Object.fromEntries(
  (Object.keys(releases) as ServiceKind[]).map((k) => [k, release(k)]),
) as Record<ServiceKind, ReturnType<typeof release>>
