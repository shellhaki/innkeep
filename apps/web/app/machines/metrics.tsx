import { live } from "./live"
import { useEffect, useState } from "react"
import { awake, catalog, machineState, type Machine, type Service } from "./model"

const points = 60
const seconds = 5

function sample(s: Service, memory: boolean, tick: number) {
  const base = memory ? catalog[s.kind].memory : s.kind === "n8n" ? 21 : s.kind === "memos" ? 3 : 9
  return Array.from({ length: points }, (_, i) => {
    const n = tick + i + s.name.length * 11
    const noise =
      Math.sin(n * 0.47) +
      0.6 * Math.sin(n * 1.77) +
      0.55 * Math.cos(n * 0.18) +
      Math.max(0, Math.sin(n * 0.24)) ** 12 * 2
    return Math.round(base * (1 + noise * (memory ? 0.018 : 0.19)))
  })
}

type Sample = { cpuPercent: number; memoryBytes: number; at: number }

function useSamples(machine?: string) {
  const [samples, setSamples] = useState<Sample[]>([])
  useEffect(() => {
    setSamples([])
    if (!machine || !live) return
    let timer: number
    let socket: WebSocket | undefined
    let generation = 0
    let cancelled = false
    let stale: number
    const retry = () => {
      if (!cancelled && !document.hidden) timer = window.setTimeout(connect, 15000)
    }
    async function connect() {
      if (cancelled || document.hidden) return
      try {
        const current = ++generation
        const ticket = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "")
        const path = "/metrics/" + encodeURIComponent(machine!)
        const result = await fetch("/api" + path + "/ticket", {
          method: "POST",
          headers: { "X-Innkeep-Ticket": ticket },
        })
        if (cancelled || document.hidden || current !== generation) return
        if (!result.ok) {
          if (result.status !== 401 && result.status !== 404) retry()
          return
        }
        socket = new WebSocket("wss://" + location.host + path + "/live", ["innkeep.v1", ticket])
        socket.onclose = retry
        socket.onmessage = (event) => {
          const point: Sample = JSON.parse(event.data)
          if (cancelled || Date.now() - point.at > 30000) return
          setSamples((rows) => (rows.at(-1)?.at === point.at ? rows : [...rows, point].slice(-points)))
          clearTimeout(stale)
          stale = window.setTimeout(() => setSamples([]), 30000)
        }
      } catch {
        retry()
      }
    }
    function stop() {
      generation++
      clearTimeout(timer)
      if (socket) {
        socket.onclose = null
        socket.close()
      }
    }
    function change() {
      stop()
      if (!document.hidden) void connect()
    }
    void connect()
    document.addEventListener("visibilitychange", change)
    return () => {
      cancelled = true
      stop()
      clearTimeout(stale)
      document.removeEventListener("visibilitychange", change)
    }
  }, [machine])
  return samples
}

function useUsage(services: Service[], remote?: string) {
  const samples = useSamples(remote)
  const [tick, setTick] = useState(() => Math.floor(Date.now() / (seconds * 1000)))
  const active = services.filter(awake)
  const idle = !active.length
  useEffect(() => {
    if (idle || live) return
    const update = () => {
      if (!document.hidden) setTick(Math.floor(Date.now() / (seconds * 1000)))
    }
    const timer = window.setInterval(update, seconds * 1000)
    document.addEventListener("visibilitychange", update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [idle])
  if (live) {
    if (!samples.length) return
    return {
      cpu: samples.map((s) => s.cpuPercent),
      memory: samples.map((s) => Math.round(s.memoryBytes / 1048576)),
      times: samples.map((s) => s.at),
    }
  }
  if (idle) return
  const total = (memory: boolean) => {
    const rows = active.map((s) => sample(s, memory, tick))
    return rows[0]!.map((_, i) => {
      const sum = rows.reduce((n, row) => n + row[i]!, 0)
      return memory ? sum : Math.min(100, sum)
    })
  }
  return {
    cpu: total(false),
    memory: total(true),
    times: Array.from({ length: points }, (_, i) => (tick - points + 1 + i) * seconds * 1000),
  }
}

function Trace({ data, max, label }: { data: number[]; max: number; label?: string }) {
  const line = data
    .map((v, i) => `${(i / Math.max(1, data.length - 1)) * 100},${100 - (v / max) * 100}`)
    .join(" ")
  return (
    <svg
      className="trace"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <polygon points={`0,100 ${line} 100,100`} />
      <polyline points={line} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const messages = {
  Empty: "No services installed",
  Sleeping: "Asleep · wakes on the next visit",
  Idle: "All services stopped",
  Online: "Starting…",
  "Needs attention": "A service failed to start",
}

/** The machine's front display. */
export function Display({ machine, services }: { machine: Machine; services: Service[] }) {
  const usage = useUsage(services, machine.remote)
  const capacity = machine.vcpu * 4096
  if (!usage)
    return (
      <div className="display quiet">{live ? "Waiting for metrics" : messages[machineState(services)]}</div>
    )
  const memory = usage.memory.at(-1)!
  return (
    <div className="display">
      <Trace data={usage.cpu} max={100} />
      <dl>
        <div>
          <dt>CPU</dt>
          <dd>{usage.cpu.at(-1)}%</dd>
        </div>
        <div>
          <dt>Memory</dt>
          <dd>
            {memory} MB <small>/ {machine.vcpu * 4} GiB</small>
            <meter aria-label="Memory in use" min={0} max={capacity} value={memory} />
          </dd>
        </div>
      </dl>
    </div>
  )
}

export function RowUsage({ service }: { service: Service }) {
  const usage = useUsage([service])
  return (
    <span className="rowusage">
      {usage && (
        <>
          <Trace data={usage.cpu} max={Math.max(...usage.cpu) * 1.4} />
          <span>
            {usage.cpu.at(-1)}% <small>CPU</small>
          </span>
          <span>
            {usage.memory.at(-1)} MB <small>memory</small>
          </span>
        </>
      )}
    </span>
  )
}

export function Charts({
  services,
  vcpu,
  remote,
}: {
  services: Service[]
  vcpu: number
  remote?: string | undefined
}) {
  const [cursor, setCursor] = useState<number>()
  const usage = useUsage(services, remote)
  if (!usage)
    return (
      <p className="notice">
        Nothing is reporting right now. Opening this page doesn’t wake a sleeping service.
      </p>
    )
  return (
    <div className="charts">
      {(["cpu", "memory"] as const).map((key) => {
        const data = usage[key]
        const memory = key === "memory"
        const unit = memory ? " MB" : "%"
        // A lone service would be a flat line against the whole machine, so scale memory to the data.
        const max = memory
          ? Math.min(vcpu * 4096, 2 ** Math.ceil(Math.log2(Math.max(1, ...data) * 1.1)))
          : 100
        const last = data.length - 1
        const at = Math.min(cursor ?? last, last)
        const label = memory ? "Memory" : "CPU"
        return (
          <figure key={key}>
            <figcaption>
              {label}
              <time>{cursor === undefined ? "Now" : new Date(usage.times[at]!).toLocaleTimeString()}</time>
            </figcaption>
            <strong>
              {data[at]}
              {unit}
              {memory && <small> of {vcpu * 4} GiB</small>}
            </strong>
            <div className="plot" onPointerLeave={() => setCursor(undefined)}>
              <span>
                {max}
                {unit}
              </span>
              <span>
                {max / 2}
                {unit}
              </span>
              <Trace
                data={data}
                max={max}
                label={`${label} history, ${Math.min(...data)}${unit} to ${Math.max(...data)}${unit}`}
              />
              {cursor !== undefined && (
                <i
                  style={{
                    left: (at / Math.max(last, 1)) * 100 + "%",
                    top: 100 - (data[at]! / max) * 100 + "%",
                  }}
                />
              )}
              <input
                type="range"
                min="0"
                max={last}
                aria-label={label + " history"}
                aria-valuetext={`${Math.round((usage.times[last]! - usage.times[at]!) / 1000)} seconds ago, ${data[at]}${unit}`}
                value={at}
                onBlur={() => setCursor(undefined)}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect()
                  const x = Math.round(((event.clientX - rect.left) * last) / rect.width)
                  setCursor(Math.max(0, Math.min(last, x)))
                }}
                onChange={(e) => setCursor(e.target.valueAsNumber)}
              />
            </div>
            <div className="axis">
              <span>{live ? new Date(usage.times[0]!).toLocaleTimeString() : "5 min ago"}</span>
              <span>Now</span>
            </div>
          </figure>
        )
      })}
    </div>
  )
}
