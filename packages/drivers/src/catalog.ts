import { catalog as cards } from "../../shared/catalog"
import { releases } from "./releases"

export type ServiceKind = keyof typeof releases
function release(kind: ServiceKind) {
  const r = releases[kind]
  const [key, value] = Object.entries(r.health)[0]!
  return {
    ...cards[kind],
    ...r,
    relay: r.relay as Record<string, string> | null,
    admin: r.admin as { username: string; email: boolean; prefix?: string; password: string } | null,
    paths: r.paths as Record<string, string>,
    derived: r.derived as readonly string[],
    access: r.access as "owner" | "public",
    ready(body: string) {
      // An app nobody has tested yet only has to answer. The relay returns 502 while it is down.
      if (key === "answers") return /^[234]\d\d$/.test(body.trim())
      if (key === "text") return body.trim() === value
      if (key === "contains") return typeof value === "string" && body.includes(value)
      try {
        return JSON.parse(body)?.[key] === value
      } catch {
        return false
      }
    },
  }
}
export const catalog = Object.fromEntries(
  (Object.keys(releases) as ServiceKind[]).map((k) => [k, release(k)]),
) as Record<ServiceKind, ReturnType<typeof release>>
