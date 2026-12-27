import { useCallback, useSyncExternalStore } from "react"

export type Sample = { cpuPercent: number; memoryBytes: number; at: number }
export type Feed = { samples: Sample[]; state: "connecting" | "live" | "silent" }

const points = 60
const fresh = 30000
const patience = 20000
const connecting: Feed = { samples: [], state: "connecting" }

/** One socket per machine, shared by every view and kept briefly between pages. */
function open(machine: string) {
  const listeners = new Set<() => void>()
  let feed = connecting
  let socket: WebSocket | undefined
  let generation = 0
  let attempts = 0
  let offset = 0
  let retry = 0
  let quiet = 0
  let flush = 0
  let closing: number
  let queue: Sample[] = []
  let running = false

  function publish(next: Feed) {
    feed = next
    for (const listener of listeners) listener()
  }
  function listen(wait: number) {
    clearTimeout(quiet)
    quiet = window.setTimeout(() => publish({ samples: [], state: "silent" }), wait)
  }
  function later() {
    if (!document.hidden) retry = window.setTimeout(connect, Math.min(15000, 1000 * 2 ** attempts++))
  }
  function drain() {
    flush = 0
    const known = feed.samples.at(-1)?.at ?? 0
    const samples = [...feed.samples, ...queue.filter((s) => s.at > known)].slice(-points)
    queue = []
    const age = Date.now() + offset - (samples.at(-1)?.at ?? 0)
    if (age > fresh) return
    listen(fresh - age)
    publish({ samples, state: "live" })
  }
  async function connect() {
    const current = ++generation
    const ticket = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "")
    const path = "/metrics/" + encodeURIComponent(machine)
    try {
      const result = await fetch("/api" + path + "/ticket", {
        method: "POST",
        headers: { "X-Innkeep-Ticket": ticket },
      })
      if (current !== generation) return
      if (!result.ok) {
        if (result.status !== 401 && result.status !== 404) later()
        return
      }
      // Sample times come from the server, so compare them with its clock.
      offset = Date.parse(result.headers.get("Date") ?? "") - Date.now() || 0
      socket = new WebSocket("wss://" + location.host + path + "/live", ["innkeep.v1", ticket])
      socket.onclose = later
      socket.onmessage = (event) => {
        attempts = 0
        queue.push(JSON.parse(event.data))
        flush ||= window.setTimeout(drain, 30)
      }
    } catch {
      if (current === generation) later()
    }
  }
  function stop() {
    generation++
    for (const timer of [retry, quiet, flush]) clearTimeout(timer)
    flush = 0
    queue = []
    if (socket) {
      socket.onclose = null
      socket.onmessage = null
      socket.close()
      socket = undefined
    }
  }
  function begin() {
    attempts = 0
    const age = Date.now() + offset - (feed.samples.at(-1)?.at ?? 0)
    if (age > fresh) publish(connecting)
    listen(age > fresh ? patience : fresh - age)
    void connect()
  }
  function change() {
    stop()
    if (!document.hidden) begin()
  }

  return {
    get: () => feed,
    subscribe(listener: () => void) {
      listeners.add(listener)
      clearTimeout(closing)
      if (!running) {
        running = true
        document.addEventListener("visibilitychange", change)
        if (!document.hidden) begin()
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size) return
        closing = window.setTimeout(() => {
          running = false
          stop()
          document.removeEventListener("visibilitychange", change)
          feeds.delete(machine)
        }, 30000)
      }
    },
  }
}

const feeds = new Map<string, ReturnType<typeof open>>()

export function useFeed(machine?: string): Feed {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!machine) return () => {}
      let feed = feeds.get(machine)
      if (!feed) feeds.set(machine, (feed = open(machine)))
      return feed.subscribe(listener)
    },
    [machine],
  )
  return useSyncExternalStore(
    subscribe,
    () => (machine && feeds.get(machine)?.get()) || connecting,
    () => connecting,
  )
}
