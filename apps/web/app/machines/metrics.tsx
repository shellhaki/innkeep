import { live } from "./live"
import { useEffect, useState } from "react"
import { useFeed } from "./samples"
import {
  awake,
  catalog,
  machineState,
  memoryWarning,
  type Kind,
  progress,
  type Machine,
  type Service,
  type Workspace,
} from "./model"

export function MemoryNotice({ machine, services, adding }: {
  machine: Machine
  services: Service[]
  adding?: Kind
}) {
  const { samples, state } = useFeed(machine.remote)
  const used = state === "live" ? samples.at(-1)!.memoryBytes / 1048576 : undefined
  const left = memoryWarning(machine.memory ? machine.memory / 4096 : machine.vcpu, services, used, adding)
  if (left === undefined) return null
  return (
    <p className="memory" role="status">
      {adding ? "After installation, expect " : "Memory is running low. You have "}
      {left ? `about ${left} MiB` : "no memory"} left.{" "}
      {!machine.memory && <a href={`/machines/${machine.name}/settings`}>Change machine size</a>}
    </p>
  )
}

const points = 60
const seconds = 5

function sample(s: Service, memory: boolean, tick: number) {
  const estimate = catalog[s.kind].memory ?? catalog[s.kind].minimum
  const base = memory ? estimate : Math.min(21, Math.ceil(Math.sqrt(estimate / 2)))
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

function useUsage(services: Service[], remote?: string) {
  const { samples } = useFeed(remote)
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

/** A moving trace for a wait with no known length. */
export function Scan() {
  return (
    <svg className="scan" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        pathLength="100"
        vectorEffect="non-scaling-stroke"
        points="0,30 18,30 26,22 34,31 52,30 60,12 68,34 76,28 98,30 108,24 116,30 134,30 142,8 150,35 158,28 176,30 184,24 200,30"
      />
    </svg>
  )
}

export function Steps({ current, total }: { current: number; total: number }) {
  return (
    <span className="steps" role="img" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-state={i < current ? "done" : i === current ? "active" : undefined} />
      ))}
    </span>
  )
}

/** Explains why a machine shows no readings, and whether they are on their way. */
function useAbsence(machine: Machine, services: Service[]) {
  const { state } = useFeed(machine.remote)
  if (!live) return { text: messages[machineState(services)], wait: false }
  const { status, job } = machine
  if (job?.action === "create") return { text: job.failed ? "Setup didn’t finish" : "Setting up", wait: !job.failed }
  if (status === "missing") return { text: "Deleted on Boxd", wait: false }
  if (status === "hibernated" || status === "suspended")
    return { text: "Asleep · wakes on the next visit", wait: false }
  if (status && !["running", "checking", "unknown", "starting"].includes(status))
    return { text: status[0]!.toUpperCase() + status.slice(1), wait: false }
  return state === "silent"
    ? { text: "No readings from this machine", wait: false }
    : { text: "Connecting to live metrics", wait: true }
}

/** The machine's front display. */
export function Display({
  machine,
  services,
  activity,
}: {
  machine: Machine
  services: Service[]
  activity: Workspace["activity"]
}) {
  const usage = useUsage(services, machine.remote)
  const { text, wait } = useAbsence(machine, services)
  const capacity = machine.memory ?? machine.vcpu * 4096
  const job = machine.job?.action === "create" && !machine.job.failed && progress(machine, services, activity)
  if (job)
    return (
      <div className="display boot">
        <Scan />
        <p role="status">{job.text}</p>
        <Steps {...job} />
      </div>
    )
  if (!usage || machine.status === "offline")
    return (
      <div className={wait ? "display boot" : "display quiet"}>
        {wait && <Scan />}
        <p>{text}</p>
      </div>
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
            {memory} MB <small>/ {+(capacity / 1024).toFixed(1)} GiB</small>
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

export function Charts({ services, machine }: { services: Service[]; machine: Machine }) {
  const [cursor, setCursor] = useState<number>()
  const { vcpu, remote } = machine
  const usage = useUsage(services, remote)
  const { text, wait } = useAbsence(machine, services)
  if (!usage || machine.status === "offline")
    return (
      <div className="charts" role="status">
        {["CPU", "Memory"].map((label) => (
          <figure key={label}>
            <figcaption>{label}</figcaption>
            <strong className={wait ? "ghost" : undefined}>{wait ? "" : "–"}</strong>
            <div className="plot vacant">
              {wait && <Scan />}
              <p>{text}</p>
            </div>
          </figure>
        ))}
      </div>
    )
  return (
    <div className="charts">
      {(["cpu", "memory"] as const).map((key) => {
        const data = usage[key]
        const memory = key === "memory"
        const unit = memory ? " MB" : "%"
        // A lone service would be a flat line against the whole machine, so scale memory to the data.
        const max = memory
          ? Math.min(machine.memory ?? vcpu * 4096, 2 ** Math.ceil(Math.log2(Math.max(1, ...data) * 1.1)))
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
              {memory && (
                <small> of {machine.memory ? +(machine.memory / 1024).toFixed(1) : vcpu * 4} GiB</small>
              )}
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
