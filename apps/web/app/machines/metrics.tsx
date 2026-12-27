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

/** Simulated samples for the awake services, or undefined when nothing is reporting. */
function useUsage(services: Service[]) {
  const [tick, setTick] = useState(() => Math.floor(Date.now() / (seconds * 1000)))
  const active = services.filter(awake)
  const idle = !active.length
  useEffect(() => {
    if (idle) return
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
  if (idle) return
  const total = (memory: boolean) => {
    const rows = active.map((s) => sample(s, memory, tick))
    return rows[0]!.map((_, i) => {
      const sum = rows.reduce((n, row) => n + row[i]!, 0)
      return memory ? sum : Math.min(100, sum)
    })
  }
  return { cpu: total(false), memory: total(true), tick }
}

function Trace({ data, max, label }: { data: number[]; max: number; label?: string }) {
  const line = data.map((v, i) => `${(i / (points - 1)) * 100},${100 - (v / max) * 100}`).join(" ")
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
  const usage = useUsage(services)
  const capacity = machine.vcpu * 4096
  if (!usage) return <div className="display quiet">{messages[machineState(services)]}</div>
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

export function Charts({ services, vcpu }: { services: Service[]; vcpu: number }) {
  const [cursor, setCursor] = useState<number>()
  const usage = useUsage(services)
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
        const max = memory ? Math.min(vcpu * 4096, 2 ** Math.ceil(Math.log2(Math.max(...data) * 1.1))) : 100
        const at = cursor ?? points - 1
        const label = memory ? "Memory" : "CPU"
        return (
          <figure key={key}>
            <figcaption>
              {label}
              <time>
                {cursor === undefined
                  ? "Now"
                  : new Date((usage.tick - (points - 1 - at)) * seconds * 1000).toLocaleTimeString()}
              </time>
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
                label={`Sample ${label} over five minutes, ${Math.min(...data)}${unit} to ${Math.max(...data)}${unit}`}
              />
              {cursor !== undefined && (
                <i
                  style={{
                    left: (at / (points - 1)) * 100 + "%",
                    top: 100 - (data[at]! / max) * 100 + "%",
                  }}
                />
              )}
              <input
                type="range"
                min="0"
                max={points - 1}
                aria-label={label + " history"}
                aria-valuetext={`${(points - 1 - at) * seconds} seconds ago, ${data[at]}${unit}`}
                value={at}
                onBlur={() => setCursor(undefined)}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect()
                  const x = Math.round(((event.clientX - rect.left) * (points - 1)) / rect.width)
                  setCursor(Math.max(0, Math.min(points - 1, x)))
                }}
                onChange={(e) => setCursor(e.target.valueAsNumber)}
              />
            </div>
            <div className="axis">
              <span>5 min ago</span>
              <span>Now</span>
            </div>
          </figure>
        )
      })}
    </div>
  )
}
