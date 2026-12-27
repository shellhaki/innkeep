import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Icon } from "./icons"
import { live } from "./live"
import type { Service } from "./model"

type Line = { time?: string; text: string; level?: "error" | "warn" }
type View = { state: "loading" | "ready" | "asleep" | "missing"; lines: Line[] }

const interval = 4000
/** Reading logs keeps a machine awake, so following ends by itself. */
const limit = 300000

/** Splits Docker's timestamp from each line and drops terminal colours. */
export function parseLogs(text: string): Line[] {
  return text
    .replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const [, prefix, time, rest] = /^([\w.-]+\s+\|\s+)?(\d{4}-\d\d-\d\dT[\d:.]+Z) ?(.*)$/.exec(line) ?? []
      const body = time ? (prefix ?? "") + rest : line
      const level = /\b(error|fatal|panic|exception)\b/i.test(body)
        ? "error"
        : /\bwarn(ing)?\b/i.test(body)
          ? "warn"
          : undefined
      return { text: body, ...(time && { time }), ...(level && { level }) }
    })
}

type Source = "install" | "runtime"

function sample(s: Service, source: Source) {
  const line = (n: number, text: string) => new Date(s.changed + n * 1000).toISOString() + " " + text
  if (source === "install")
    return ["Network created", "Volume created", "Image pulled", "Container created", "Container started"].join("\n")
  return [
    line(0, `Starting ${s.name}`),
    line(1, "Loaded settings from the data volume"),
    line(2, "warn: no mail server is set, so email is off"),
    line(3, "Database ready"),
    line(4, "Health check passed"),
  ].join("\n")
}

async function read(s: Service, source: Source): Promise<View> {
  if (!live) return { state: "ready", lines: parseLogs(sample(s, source)) }
  const response = await fetch(`/api/logs/${s.machine}/${s.name}/${source}`, { cache: "no-store", redirect: "error" })
  if (!response.ok) throw new Error()
  const { state, text } = await response.json()
  return { state, lines: parseLogs(text ?? "") }
}

const absent = {
  asleep: "This machine is asleep. Opening logs won’t wake it, so visit the app first, then refresh.",
  missing: "This machine no longer exists on Boxd.",
}

export function Logs({ service: s }: { service: Service }) {
  const installing = s.phase === "Starting" || s.phase === "Failed"
  const [chosen, setSource] = useState<Source>()
  // Until the person picks one, show the log that matters now.
  const source = chosen ?? (installing ? "install" : "runtime")
  const [view, setView] = useState<View>({ state: "loading", lines: [] })
  const [error, setError] = useState("")
  const [follow, setFollow] = useState(s.phase === "Starting")
  const [reading, setReading] = useState(false)
  const [round, setRound] = useState(0)
  const [query, setQuery] = useState("")
  const [copied, setCopied] = useState("")
  const box = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  useEffect(() => {
    setView({ state: "loading", lines: [] })
    pinned.current = true
    return () => setError("")
  }, [s.machine, s.name, source])

  useEffect(() => {
    let disposed = false
    let timer = 0
    const end = Date.now() + limit
    async function load() {
      if (!document.hidden) {
        setReading(true)
        try {
          const next = await read(s, source)
          if (disposed) return
          setView(next)
          setError("")
        } catch {
          if (disposed) return
          setError("Couldn’t read the logs. Check that Boxd is reachable, then refresh.")
          setView((v) => (v.state === "loading" ? { state: "ready", lines: [] } : v))
        }
        setReading(false)
      }
      if (!follow) return
      if (Date.now() > end) return setFollow(false)
      timer = window.setTimeout(load, interval)
    }
    void load()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [s.machine, s.name, s.phase, source, follow, round])

  useLayoutEffect(() => {
    if (box.current && pinned.current) box.current.scrollTop = box.current.scrollHeight
  }, [view, query])

  const search = query.trim().toLowerCase()
  const lines = view.lines.filter((l) => l.text.toLowerCase().includes(search))
  const message =
    view.state === "asleep" || view.state === "missing"
      ? absent[view.state]
      : view.state === "ready" && !lines.length && !error
        ? view.lines.length
          ? `No lines contain “${query}”.`
          : source === "install"
            ? "No install output yet."
            : "This app hasn’t written any logs yet."
        : ""

  return (
    <section className="logs">
      <header>
        <h2 className="sr-only">Logs</h2>
        <fieldset className="sources">
          <legend className="sr-only">Log source</legend>
          {(["install", "runtime"] as const).map((name) => (
            <label key={name}>
              <input type="radio" name="source" checked={source === name} onChange={() => setSource(name)} />
              {name === "install" ? "Install" : "Runtime"}
            </label>
          ))}
        </fieldset>
        <input
          type="search"
          aria-label="Filter logs"
          placeholder="Filter…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" aria-pressed={follow} onClick={() => setFollow(!follow)}>
          <i />
          Follow
        </button>
        <button
          type="button"
          className="icon"
          title="Refresh"
          aria-label="Refresh logs"
          aria-busy={reading}
          disabled={reading}
          onClick={() => setRound(round + 1)}
        >
          {reading ? <i className="spinner" /> : <Icon name="restart" size={16} />}
        </button>
        <button
          type="button"
          className="icon"
          title="Copy"
          aria-label="Copy logs"
          disabled={!lines.length}
          onClick={async () => {
            const text = lines.map((l) => (l.time ? l.time + " " : "") + l.text).join("\n")
            const done = await navigator.clipboard.writeText(text).then(
              () => "Copied",
              () => "Copying was blocked",
            )
            setCopied(done)
            setTimeout(() => setCopied(""), 2000)
          }}
        >
          <Icon name={copied === "Copied" ? "check" : "copy"} size={16} />
        </button>
      </header>
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <div
        ref={box}
        className="lines"
        role="region"
        aria-label={`${s.name} ${source} log`}
        tabIndex={0}
        onScroll={(e) => {
          const { scrollHeight, scrollTop, clientHeight } = e.currentTarget
          pinned.current = scrollHeight - scrollTop - clientHeight < 24
        }}
      >
        {view.state === "loading" ? (
          <div className="unread" role="status">
            <span className="sr-only">Reading logs</span>
            {[62, 48, 75, 38, 56].map((width) => (
              <i key={width} style={{ width: width + "%" }} />
            ))}
          </div>
        ) : message ? (
          <p>{message}</p>
        ) : (
          <ol>
            {lines.map((l, i) => (
              <li key={i} data-level={l.level}>
                {l.time && (
                  <time dateTime={l.time} title={new Date(l.time).toLocaleString()}>
                    {new Date(l.time).toLocaleTimeString(undefined, { hourCycle: "h23" })}
                  </time>
                )}
                <span>{l.text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <small role="status">
        {copied ||
          (follow
            ? "Updating every 4 seconds for up to 5 minutes. This keeps the machine awake."
            : "Latest 300 lines. Logs are read from your machine and aren’t stored by Innkeep.")}
      </small>
    </section>
  )
}
