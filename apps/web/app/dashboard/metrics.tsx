import { useEffect, useState } from "react"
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

export function Metrics({ service: s, compact = false }: { service: Service; compact?: boolean }) {
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 5000))
  const idle = s.phase === "Sleeping" || s.phase === "Starting" || s.phase === "Failed"
  useEffect(() => {
    if (idle) return
    const update = () => {
      if (!document.hidden) setTick(Math.floor(Date.now() / 5000))
    }
    const timer = window.setInterval(update, 5000)
    document.addEventListener("visibilitychange", update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [idle])
  if (idle)
    return (
      <span className="quiet">
        {compact
          ? "—"
          : s.phase === "Sleeping"
            ? "Sampling paused while asleep. Viewing this page leaves the machine asleep."
            : "Waiting for a healthy machine."}
      </span>
    )
  return (
    <div className={compact ? "spark" : "charts"}>
      {(compact ? [false] : [false, true]).map((memory) => {
        const data = values(s, memory, tick)
        const unit = memory ? " MB" : "%"
        const max = compact ? Math.max(...data) * 1.16 : memory ? 1024 : 100
        const points = data.map((v, i) => [i * 5, 98 - (v / max) * 94].join(",")).join(" ")
        return (
          <div className="plot" key={String(memory)}>
            {!compact && <span>{memory ? "Memory" : "CPU"}</span>}
            <strong>
              {data.at(-1)}
              {unit}
            </strong>
            <svg
              viewBox="0 0 295 100"
              preserveAspectRatio="none"
              role="img"
              aria-label={`Sample ${memory ? "memory" : "CPU"} over five minutes, ${Math.min(...data)}${unit} to ${Math.max(...data)}${unit}`}
            >
              {!compact && (
                <path d="M0 4h295M0 51h295M0 98h295" stroke="#333" fill="none" strokeDasharray="3 4" />
              )}
              <polyline
                points={points}
                vectorEffect="non-scaling-stroke"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            </svg>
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
