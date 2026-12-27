import { useEffect, useState } from "react"
import { Icon } from "./icons"
import { catalog, type Service } from "./model"

function values(s: Service, memory: boolean, tick: number) {
  const base = memory ? catalog[s.kind].memory : s.kind === "n8n" ? 21 : s.kind === "memos" ? 3 : 9
  return Array.from({ length: 60 }, (_, i) => {
    const n = tick + i + s.name.length * 11
    const noise =
      Math.sin(n * 0.47) +
      0.6 * Math.sin(n * 1.77) +
      0.55 * Math.cos(n * 0.18) +
      Math.max(0, Math.sin(n * 0.24)) ** 12 * 2
    return Math.round(base * (1 + noise * (memory ? 0.018 : 0.19)))
  })
}

export function Metrics({ services, compact = false }: { services: Service[]; compact?: boolean }) {
  const [cursor, setCursor] = useState<number>()
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 5000))
  const active = services.filter((s) => !["Sleeping", "Starting", "Failed"].includes(s.phase))
  const idle = !active.length
  useEffect(() => {
    if (idle) return
    const small = matchMedia("(max-width: 700px)")
    const update = () => {
      if (!document.hidden && !(compact && small.matches)) setTick(Math.floor(Date.now() / 5000))
    }
    const timer = window.setInterval(update, 5000)
    document.addEventListener("visibilitychange", update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [idle, compact])
  if (idle)
    return (
      <span className="quiet">
        {compact
          ? "—"
          : services.every((s) => s.phase === "Sleeping")
            ? "Sampling paused while asleep. Viewing this page leaves the service asleep."
            : "Waiting for a healthy service."}
      </span>
    )
  return (
    <div className={compact ? "spark" : "charts"}>
      {(compact ? [false] : [false, true]).map((memory) => {
        const samples = active.map((s) => values(s, memory, tick))
        const data = samples[0]!.map((_, i) => {
          const total = samples.reduce((sum, row) => sum + row[i]!, 0)
          return memory ? total : Math.min(100, total)
        })
        const unit = memory ? " MB" : "%"
        const max = compact
          ? Math.max(...data) * 1.16
          : memory
            ? Math.ceil(Math.max(...data) / 1024) * 1024
            : 100
        const points = data.map((v, i) => [i * 5, 98 - (v / max) * 94].join(",")).join(" ")
        return (
          <div className="plot" key={String(memory)}>
            {!compact && (
              <span className="metric-title">
                <Icon name={memory ? "memory" : "cpu"} />
                {memory ? "Memory" : "CPU"}
              </span>
            )}
            <strong>
              {data[cursor ?? 59]}
              {unit}
            </strong>
            {!compact && cursor !== undefined && (
              <time>{new Date((tick - (59 - cursor)) * 5000).toLocaleTimeString()}</time>
            )}
            <div className="trace" onPointerLeave={() => setCursor(undefined)}>
              <svg
                viewBox="0 0 295 100"
                preserveAspectRatio="none"
                role="img"
                aria-label={`Sample ${memory ? "memory" : "CPU"} over five minutes, ${Math.min(...data)}${unit} to ${Math.max(...data)}${unit}`}
              >
                {!compact && (
                  <path d="M0 4h295M0 51h295M0 98h295" stroke="#333" fill="none" strokeDasharray="3 4" />
                )}
                {!compact && (
                  <>
                    <polygon points={`0,98 ${points} 295,98`} fill="currentColor" fillOpacity=".12" />
                  </>
                )}
                <polyline
                  points={points}
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                {cursor !== undefined && (
                  <line
                    x1={cursor * 5}
                    y1="0"
                    x2={cursor * 5}
                    y2="100"
                    stroke="white"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
              {!compact && (
                <input
                  type="range"
                  min="0"
                  max="59"
                  step="1"
                  aria-label={(memory ? "Memory" : "CPU") + " history"}
                  aria-valuetext={(59 - (cursor ?? 59)) * 5 + " seconds ago, " + data[cursor ?? 59] + unit}
                  value={cursor ?? 59}
                  onBlur={() => setCursor(undefined)}
                  onPointerMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    setCursor(
                      Math.max(0, Math.min(59, Math.round(((event.clientX - rect.left) * 59) / rect.width))),
                    )
                  }}
                  onChange={(e) => setCursor(e.target.valueAsNumber)}
                />
              )}
            </div>
            {!compact && (
              <small>
                5 min ago{" "}
                <span>
                  Now · scale 0–{max}
                  {unit}
                </span>
              </small>
            )}
          </div>
        )
      })}
    </div>
  )
}
