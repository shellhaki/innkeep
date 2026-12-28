import { slotInfo } from "./slot"

export function tunnelOrigin(id: string) {
  const label = id.replaceAll("-", "")
  if (!/^[a-f0-9]{32}$/.test(label)) throw Error("Invalid machine")
  return "https://ik" + label + ".innkeep.tech"
}

// All tunnel traffic goes through this boundary. Never follow a redirect with a connector credential.
export function tunnelFetch(id: string, key: string, path: string, init: RequestInit = {}, slot?: number) {
  const headers = new Headers(init.headers)
  headers.delete("x-innkeep-control")
  headers.delete("x-innkeep-port")
  headers.set("Authorization", "Bearer " + key)
  if (slot !== undefined) headers.set("x-innkeep-port", String(slotInfo(slot).port))
  else headers.set("x-innkeep-control", "1")
  return fetch(tunnelOrigin(id) + path, { ...init, headers, redirect: "manual", cache: "no-store" })
}

export async function facts(id: string, key: string) {
  const response = await tunnelFetch(id, key, "/facts", { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw Error("Offline")
  const data = await response.json<{ id: string; vcpu: number; memory: number }>()
  if (
    data.id !== id.replaceAll("-", "") ||
    !Number.isSafeInteger(data.memory) ||
    data.memory < 1 ||
    !Number.isSafeInteger(data.vcpu) ||
    data.vcpu < 1
  )
    throw Error("Invalid server")
  return data
}

export function connector(id: string, key: string, slots: number[]) {
  const label = id.replaceAll("-", "")
  const domain = new URL(tunnelOrigin(id)).hostname
  const remote = "own-" + label
  const check = (machine: string) => {
    if (machine !== remote) throw Error("Wrong machine")
  }
  async function send(machine: string, path: string, input: object) {
    check(machine)
    const response = await tunnelFetch(id, key, path, {
      method: "POST",
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(90000),
    })
    if (!response.ok) throw Error("Server unavailable")
    return response
  }
  const noop = async (machine: string) => check(machine)
  const unavailable = async (): Promise<never> => {
    throw Error("Unavailable on your own server")
  }
  return {
    async list() {
      const { vcpu } = await facts(id, key)
      const machine = {
        name: "ik-" + label.slice(0, 16),
        id: remote,
        labels: { innkeep: id },
        shared: false,
        networking: { isolated: true },
        resources: { vcpu },
        status: "running",
        access: { url: "https://" + domain },
      }
      return Object.assign([machine], { unavailable: [], elsewhere: [] })
    },
    async exec(machine: string, input: { command: string | string[] }) {
      const response = await send(machine, "/exec", input)
      const result = await response.json<{ success: boolean; stdout: string }>()
      if (typeof result.success !== "boolean" || typeof result.stdout !== "string")
        throw Error("Invalid command reply")
      return result
    },
    files: {
      async upload(machine: string, path: string, data: string) {
        await send(machine, "/upload", { path, data })
      },
    },
    proxies: {
      async list(machine: string) {
        check(machine)
        return [0, ...slots].map((n) => ({
          isDefault: n === 0,
          name: n ? slotInfo(n).project : null,
          port: n ? slotInfo(n).port : 65534,
          machineId: machine,
          auth: true,
          authSetting: "on",
          domain,
        }))
      },
      create: noop,
      delete: noop,
      setAuth: noop,
      setPort: unavailable,
    },
    resume: unavailable,
    wake: unavailable,
    waitUntilReady: unavailable,
    resize: unavailable,
    create: unavailable,
    delete: unavailable,
    setAutoHibernateTimeout: noop,
    setIdleIgnoreOutbound: noop,
    setDeleteAfter: noop,
  }
}
