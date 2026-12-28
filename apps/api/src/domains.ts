import type { App } from "@innkeep/db"
import { catalog } from "@innkeep/drivers"
import { z } from "zod"
import type { Bindings } from "./index"

export const hostname = z
  .string()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
/** Finds the app behind a site address such as blog--dokploy-abc234.innkeep.tech. */
export function siteOwner(name: string) {
  return /^[a-z0-9][a-z0-9-]*--([a-z0-9-]+\.innkeep\.tech)$/.exec(name)?.[1]
}
export const custom = hostname.refine((x) => !/(^|\.)(innkeep\.tech|boxd\.sh)$/.test(x))
/** An app that hosts other sites keeps its own address, because added domains belong to those sites. */
export function primary(s: App) {
  if (catalog[s.kind].sites) return s.free!
  return s.domains?.find((d) => d.status === "active")?.name ?? s.free!
}

const record = z.object({ id: z.uuid(), hostname, status: z.string(), ssl: z.object({ status: z.string() }) })
type Domain = NonNullable<App["domains"]>[number]
export async function syncDomain(env: Bindings, d: Domain, free: string, remove: boolean): Promise<Domain> {
  // Look a removed name up even without an id: the reply that carried it may have been lost.
  if (remove && !d.id && !(env.CF_API_TOKEN && env.CF_ZONE_ID)) return d
  if (!env.CF_API_TOKEN || !env.CF_ZONE_ID) throw new Error("Domains unavailable")
  const base = "https://api.cloudflare.com/client/v4/zones/" + env.CF_ZONE_ID + "/custom_hostnames"
  async function call(path: string, method = "GET", body?: object) {
    const response = await fetch(base + path, {
      method,
      // Workers refuse "error". A redirect is not ok, so it still fails below.
      redirect: "manual",
      headers: {
        Authorization: "Bearer " + env.CF_API_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
    if (method === "DELETE" && response.status === 404) return null
    if (!response.ok) throw new Error("Domain request failed")
    return z.object({ success: z.literal(true), result: z.unknown() }).parse(await response.json()).result
  }
  if (!remove) {
    // A generic SaaS origin alone does not prove which tenant owns this name.
    const dns = await fetch("https://cloudflare-dns.com/dns-query?type=CNAME&name=" + d.name, {
      headers: { Accept: "application/dns-json" },
    })
    const answer = z
      .object({
        Answer: z.array(z.object({ name: z.string(), type: z.number(), data: z.string() })).optional(),
      })
      .parse(await dns.json())
    const matches = answer.Answer?.some(
      (a) =>
        a.type === 5 &&
        a.name.replace(/\.$/, "") === d.name &&
        a.data.toLowerCase().replace(/\.$/, "") === free,
    )
    if (!matches) return { ...d, status: "waiting for DNS" }
  }
  // Recover a create whose response was lost, and make deletion replayable.
  let item = z
    .array(record)
    .parse(await call("?hostname=" + d.name))
    .find((x) => x.hostname === d.name)
  if (item && d.id && item.id !== d.id) throw new Error("Hostname changed")
  if (remove) {
    if (item) await call("/" + item.id, "DELETE")
    return d
  }
  if (!item)
    item = record.parse(await call("", "POST", { hostname: d.name, ssl: { method: "http", type: "dv" } }))
  if (item.hostname !== d.name) throw new Error("Unexpected hostname")
  const problem = /error|fail|blocked|deleted|expired/.test(item.status + " " + item.ssl.status)
  return {
    name: d.name,
    id: item.id,
    status: problem
      ? "problem"
      : item.status === "active" && item.ssl.status === "active"
        ? "active"
        : "issuing certificate",
  }
}
