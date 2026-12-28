import { tunnelOrigin } from "@innkeep/drivers"
import { z } from "zod"
import type { Bindings } from "./index"

export function enabled(env: Bindings) {
  return !!(env.CF_ACCOUNT_ID && env.CF_API_TOKEN && env.CF_ZONE_ID)
}

const tunnelSchema = z.object({ id: z.uuid(), name: z.string() })
const dnsSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  name: z.string(),
  content: z.string(),
  type: z.string(),
  proxied: z.boolean(),
  comment: z.string().nullable().optional(),
})

export async function manageTunnel(env: Bindings, id: string, remove = false) {
  if (!enabled(env)) throw Error("Tunnel unavailable")
  const hostname = new URL(tunnelOrigin(id)).hostname
  const name = "innkeep-" + id
  const tunnels = "/accounts/" + env.CF_ACCOUNT_ID + "/cfd_tunnel"
  const records = "/zones/" + env.CF_ZONE_ID + "/dns_records"
  async function call(path: string, method = "GET", body?: object) {
    const r = await fetch("https://api.cloudflare.com/client/v4" + path, {
      method,
      headers: { Authorization: "Bearer " + env.CF_API_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Workers refuse "error". A redirect is not ok, so it still fails below.
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    })
    if (method === "DELETE" && r.status === 404) return null
    if (!r.ok) throw Error("Tunnel request failed")
    return z.object({ success: z.literal(true), result: z.unknown() }).parse(await r.json()).result
  }
  async function find() {
    return z
      .array(tunnelSchema)
      .parse(await call(tunnels + "?is_deleted=false&name=" + name))
      .find((t) => t.name === name)
  }
  async function dns() {
    return z
      .array(dnsSchema)
      .parse(await call(records + "?name=" + hostname))
      .find((r) => r.name === hostname)
  }
  let tunnel = await find()
  if (!tunnel && !remove) {
    try {
      tunnel = tunnelSchema.parse(await call(tunnels, "POST", { name, config_src: "cloudflare" }))
    } catch {
      tunnel = await find()
    }
  }
  if (!tunnel) {
    if (remove) {
      const orphan = await dns()
      if (orphan?.comment === name && orphan.type === "CNAME" && orphan.content.endsWith(".cfargotunnel.com"))
        await call(records + "/" + orphan.id, "DELETE")
      return ""
    }
    throw Error("Tunnel unavailable")
  }
  if (tunnel.name !== name) throw Error("Unexpected tunnel")
  const path = tunnels + "/" + tunnel.id
  const content = tunnel.id + ".cfargotunnel.com"
  let record = await dns()
  const matches = () => record && record.type === "CNAME" && record.content === content && record.proxied
  if (remove) {
    if (record && matches()) await call(records + "/" + record.id, "DELETE")
    await call(path + "/connections", "DELETE")
    await call(path, "DELETE")
    return ""
  }
  await call(path + "/configurations", "PUT", {
    config: { ingress: [{ hostname, service: "http://127.0.0.1:29771" }, { service: "http_status:404" }] },
  })
  if (!record) {
    try {
      record = dnsSchema.parse(
        await call(records, "POST", { type: "CNAME", name: hostname, content, proxied: true, comment: name }),
      )
    } catch {
      record = await dns()
    }
  }
  if (!matches()) throw Error("Unexpected DNS record")
  return z
    .string()
    .min(20)
    .parse(await call(path + "/token"))
}
