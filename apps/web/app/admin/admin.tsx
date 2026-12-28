"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { agents, type AgentKind } from "../../../../packages/shared/agents"
import { catalog } from "../../../../packages/shared/catalog"
import { Problem, Submit, useTask } from "../machines/form"
import { Scan } from "../machines/metrics"
import { AppIcon } from "../machines/service"

type Kind = keyof typeof catalog
type Count = { phase: string; count: number }
type Subject = { type: "app" | "agent" | "machine"; kind: string | null }
type Node = { region: string; vcpu: number; own: boolean; cpu?: number; used?: number; total?: number }
type Day = { day: string; users: number; machines: number; installs: number }
type Stats = {
  users: { total: number; recent: number; connected: number }
  machines: { boxd: number; own: number; vcpu: number; memory: number; regions: Record<string, number> }
  boxd: { hours: number; created: number }
  services: Count[]
  agents: Count[]
  top: { type: "app" | "agent"; kind: string; count: number }[]
  installs: { done: number; failed: number }
  growth: Day[]
  recent: (Subject & { text: string; at: number })[]
  fleet: Node[]
  at: number
}

const every = 20000
const n = (value: number, digits = 0) => value.toLocaleString(undefined, { maximumFractionDigits: digits })
const gib = (mib: number) => n(mib / 1024, 1) + " GiB"
const plural = (count: number, word: string) => `${n(count)} ${word}${count === 1 ? "" : "s"}`

function useStats() {
  const [stats, setStats] = useState<Stats | null>()
  const [error, setError] = useState(false)
  const signedIn = !!stats
  async function refresh() {
    try {
      const response = await fetch("/api/admin/stats", { cache: "no-store", redirect: "error" })
      if (response.status === 401) return setStats(null)
      if (!response.ok) throw new Error()
      setStats(await response.json())
      setError(false)
    } catch {
      setError(true)
    }
  }
  useEffect(() => void refresh(), [])
  useEffect(() => {
    if (!signedIn && !error) return
    const update = () => {
      if (!document.hidden) void refresh()
    }
    const timer = setInterval(update, every)
    document.addEventListener("visibilitychange", update)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [signedIn, error])
  return { stats, error, refresh, forget: () => setStats(null) }
}

function SignIn({ done }: { done: () => Promise<void> }) {
  const { pending, error, run } = useTask()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    void run(async () => {
      const status = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "error",
      }).then((r) => r.status, () => 0)
      if (status === 204) return done()
      if (status === 401) return "Wrong username or password."
      if (status === 429) return "Too many attempts. Try again in an hour."
      if (status === 503) return "Admin sign-in is not set up on this server."
      return "We couldn’t sign you in. Please try again."
    })
  }
  return (
    <main className="login">
      <img src="/innkeep.svg" width="116" height="29" alt="Innkeep" />
      <form onSubmit={submit}>
        <h1>Admin</h1>
        <label className="field">
          Username
          <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={128} required autoFocus />
        </label>
        <label className="field">
          Password
          <input name="password" type="password" autoComplete="current-password" maxLength={512} required />
        </label>
        <Problem>{error}</Problem>
        <Submit pending={pending} waiting="Signing in">
          Sign in
        </Submit>
      </form>
    </main>
  )
}

/** Machine time keeps running between two updates, so count it on from the last one. */
function Clock({ hours, machines, at }: { hours: number; machines: number; at: number }) {
  const [now, setNow] = useState(at)
  useEffect(() => {
    // The server's time and this device's clock can differ, so measure only what has passed here.
    const start = performance.now()
    setNow(at)
    const timer = setInterval(() => setNow(at + performance.now() - start), 1000)
    return () => clearInterval(timer)
  }, [at])
  const seconds = Math.floor(hours * 3600 + ((now - at) / 1000) * machines)
  const two = (value: number) => String(value).padStart(2, "0")
  return (
    <span className="clock">
      {n(Math.floor(seconds / 3600))}
      <small>h</small> {two(Math.floor(seconds / 60) % 60)}
      <small>m</small> {two(seconds % 60)}
      <small>s</small>
    </span>
  )
}

function Blade({ node }: { node: Node }) {
  const on = node.cpu !== undefined
  const memory = on ? (node.used! / node.total!) * 100 : 0
  return (
    <li className="blade" data-on={on || undefined}>
      <span className="status" data-state={on ? "Running" : "Stopped"}>
        <i />
        {on ? "Reporting" : "Silent"}
      </span>
      <strong>{node.own ? "Own server" : node.region}</strong>
      <small>{node.vcpu} vCPU</small>
      {[
        { label: "CPU", value: node.cpu ?? 0 },
        { label: "Memory", value: memory },
      ].map(({ label, value }) => (
        <span className="gauge" key={label}>
          <span>{label}</span>
          <span>{on ? n(value) + "%" : "–"}</span>
          <i style={{ "--level": value / 100 } as React.CSSProperties} />
        </span>
      ))}
    </li>
  )
}

const groups = [
  { label: "Active", phases: ["Running", "Restored", "Rehearsing", "Awaiting approval", "Applying"] },
  { label: "Paused", phases: ["Stopped"] },
  { label: "Starting", phases: ["Starting"] },
  { label: "Failed", phases: ["Failed"] },
]

function Phases({ title, data, noun }: { title: string; data: Count[]; noun: string }) {
  const total = data.reduce((sum, x) => sum + x.count, 0)
  const parts = groups.map(({ label, phases }) => ({
    label,
    count: data.reduce((sum, x) => sum + (phases.includes(x.phase) ? x.count : 0), 0),
  }))
  return (
    <section className="tile">
      <h2>{title}</h2>
      <p className="figure">
        {n(total)} <small>{noun}</small>
      </p>
      <div className="share" aria-hidden="true">
        {parts.map(({ label, count }) => count > 0 && <i key={label} data-part={label} style={{ flexGrow: count }} />)}
      </div>
      <dl className="parts">
        {parts.map(({ label, count }) => (
          <div key={label}>
            <dt data-part={label}>{label}</dt>
            <dd>{n(count)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Growth({ title, data, field }: { title: string; data: Day[]; field: "users" | "machines" | "installs" }) {
  const [cursor, setCursor] = useState<number>()
  const last = data.length - 1
  const at = cursor ?? last
  const values = data.map((d) => d[field])
  const max = Math.max(4, Math.ceil((values[last]! * 1.25) / 4) * 4)
  const x = (i: number) => (i / last) * 100
  const y = (value: number) => 100 - (value / max) * 100
  // Totals change on a day, not between two days, so draw steps.
  const line = values.map((v, i) => (i ? `${x(i)},${y(values[i - 1]!)} ` : "") + `${x(i)},${y(v)}`).join(" ")
  const date = (i: number) =>
    new Date(data[i]!.day + "T00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })
  return (
    <figure>
      <figcaption>
        {title}
        <time>{cursor === undefined ? "Today" : date(at)}</time>
      </figcaption>
      <strong>
        {n(values[at]!)}
        {cursor === undefined && <small>+{n(values[last]! - values[0]!)} since {date(0)}</small>}
      </strong>
      <div className="plot" onPointerLeave={() => setCursor(undefined)}>
        <span>{n(max)}</span>
        <span>{n(max / 2)}</span>
        <svg className="trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,100 ${line} 100,100`} />
          <polyline points={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {cursor !== undefined && <i style={{ left: x(at) + "%", top: y(values[at]!) + "%" }} />}
        <input
          type="range"
          min="0"
          max={last}
          value={at}
          aria-label={title + " by day"}
          aria-valuetext={`${date(at)}, ${n(values[at]!)}`}
          onBlur={() => setCursor(undefined)}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            setCursor(Math.max(0, Math.min(last, Math.round(((event.clientX - rect.left) * last) / rect.width))))
          }}
          onChange={(event) => setCursor(event.target.valueAsNumber)}
        />
      </div>
      <div className="axis">
        <span>{date(0)}</span>
        <span>Today</span>
      </div>
    </figure>
  )
}

/** An app or agent can leave the catalog while old records still name it. */
function describe({ type, kind }: Subject) {
  if (type === "agent" && kind && Object.hasOwn(agents, kind)) {
    const { title, icon } = agents[kind as AgentKind]
    return { title, icon: <AppIcon kind="memos" icon={icon} /> }
  }
  if (type === "app" && kind && Object.hasOwn(catalog, kind))
    return { title: catalog[kind as Kind].title, icon: <AppIcon kind={kind as Kind} /> }
  const title = type === "machine" ? "Machine" : type === "agent" ? "Agent" : "Removed app"
  return { title, icon: <span className="app-icon">{title[0]}</span> }
}

function ago(at: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - at) / 60000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return minutes + " min ago"
  if (minutes < 1440) return plural(Math.floor(minutes / 60), "hour") + " ago"
  return plural(Math.floor(minutes / 1440), "day") + " ago"
}

function Dashboard({ stats, stale, signOut }: { stats: Stats; stale: boolean; signOut: () => Promise<string | void> }) {
  const { pending, error, run } = useTask()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const { users, machines, boxd, fleet, installs } = stats
  const total = machines.boxd + machines.own
  const reporting = fleet.filter((x) => x.cpu !== undefined)
  const busy = reporting.reduce((sum, x) => sum + (x.vcpu * x.cpu!) / 100, 0)
  const used = reporting.reduce((sum, x) => sum + x.used!, 0) / 1048576
  const attempts = installs.done + installs.failed
  const most = Math.max(1, ...stats.top.map((x) => x.count))
  const sum = (list: Count[]) => list.reduce((all, x) => all + x.count, 0)
  return (
    <main>
      <header className="heading">
        <div>
          <img src="/innkeep.svg" width="96" height="24" alt="Innkeep" />
          <h1 ref={heading} tabIndex={-1}>
            Admin
          </h1>
        </div>
        <div className="actions">
          <span className="status" data-state={stale ? "Offline" : "Online"} role="status">
            <i />
            {stale ? "Can’t refresh. Showing older numbers." : "Live"}
          </span>
          <button disabled={pending} aria-busy={pending} onClick={() => void run(signOut)}>
            Sign out
          </button>
        </div>
      </header>
      <Problem>{error}</Problem>

      <section className="chassis control" aria-label="Totals">
        <div className="display">
          <dl>
            {[
              { label: "Users", value: users.total, note: `+${n(users.recent)} this week` },
              { label: "Machines", value: total, note: `${n(reporting.length)}${fleet.length < total ? " of " + n(fleet.length) : ""} reporting now` },
              { label: "Services", value: sum(stats.services), note: "hosted" },
              { label: "Agents", value: sum(stats.agents), note: "installed" },
            ].map(({ label, value, note }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{n(value)}</dd>
                <small>{note}</small>
              </div>
            ))}
          </dl>
          <div className="odometer">
            <span>Boxd machine time</span>
            <Clock hours={boxd.hours} machines={machines.boxd} at={stats.at} />
          </div>
        </div>
        {fleet.length ? (
          <ul className="blades" aria-label="Machines">
            {fleet.map((node, i) => (
              <Blade key={i} node={node} />
            ))}
          </ul>
        ) : (
          <p className="none">No machines yet. The first one appears here.</p>
        )}
        <p className="engraving">
          <span>
            {plural(machines.boxd, "Boxd machine")}, {plural(machines.own, "own server")}
          </span>
          {fleet.length < total && <span>Showing the first {n(fleet.length)}</span>}
        </p>
      </section>

      <div className="sums">
        <Phases title="Services" data={stats.services} noun="hosted" />
        <Phases title="Agents" data={stats.agents} noun="installed" />
        <section className="tile">
          <h2>Capacity</h2>
          <p className="figure">
            {n(machines.vcpu)} <small>vCPU</small>
          </p>
          <dl className="detail">
            <div>
              <dt>CPU in use now</dt>
              <dd>{reporting.length ? n(busy, 2) + " vCPU" : "–"}</dd>
            </div>
            <div>
              <dt>Memory in use now</dt>
              <dd>{reporting.length ? gib(used) : "–"}</dd>
            </div>
            <div>
              <dt>Memory in total</dt>
              <dd>{gib(machines.memory)}</dd>
            </div>
          </dl>
        </section>
        <section className="tile">
          <h2>Boxd use</h2>
          <p className="figure">
            {n(boxd.hours, boxd.hours < 100 ? 1 : 0)} <small>machine hours</small>
          </p>
          <dl className="detail">
            <div>
              <dt>Machines now</dt>
              <dd>{n(machines.boxd)}</dd>
            </div>
            <div>
              <dt>Created so far</dt>
              <dd>{n(boxd.created)}</dd>
            </div>
            <div>
              <dt>Users with a machine</dt>
              <dd>
                {n(users.connected)} of {n(users.total)}
              </dd>
            </div>
          </dl>
          <small>From creation to deletion. Includes time asleep.</small>
        </section>
      </div>

      <h2 className="part">Growth</h2>
      <div className="charts trio">
        <Growth title="Users" data={stats.growth} field="users" />
        <Growth title="Machines created" data={stats.growth} field="machines" />
        <Growth title="Installs" data={stats.growth} field="installs" />
      </div>

      <div className="pair">
        <section>
          <h2 className="part">Most installed</h2>
          {stats.top.length ? (
            <ol className="ranking">
              {stats.top.map((item) => {
                const { title, icon } = describe(item)
                return (
                  <li key={item.type + item.kind}>
                    {icon}
                    <span>
                      <strong>{title}</strong>
                      <i style={{ "--level": item.count / most } as React.CSSProperties} />
                    </span>
                    <b>{n(item.count)}</b>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="notice">Nothing is installed yet.</p>
          )}
          {attempts > 0 && (
            <p className="rate">
              {n(installs.done)} of {n(attempts)} app installs worked ({n((installs.done / attempts) * 100)}%).
            </p>
          )}
        </section>
        <section>
          <h2 className="part">Latest activity</h2>
          {stats.recent.length ? (
            <ol className="feed">
              {stats.recent.map((event, i) => (
                <li key={event.at + "-" + i}>
                  <strong>{describe(event).title}</strong>
                  <span>{event.text.split(". ")[0]!.replace(/^Agent /, "").replaceAll("Machine ", "").toLowerCase()}</span>
                  <time dateTime={new Date(event.at).toISOString()}>{ago(event.at, stats.at)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="notice">Nothing has happened yet.</p>
          )}
        </section>
      </div>
    </main>
  )
}

export default function Admin() {
  const { stats, error, refresh, forget } = useStats()
  if (stats === null) return <SignIn done={refresh} />
  if (!stats)
    return (
      <main className="welcome">
        <div className={error ? "display quiet" : "display boot"}>
          {!error && <Scan />}
          <p role="status">{error ? "Can’t reach Innkeep. Trying again." : "Reading the numbers"}</p>
        </div>
      </main>
    )
  return (
    <Dashboard
      stats={stats}
      stale={error}
      signOut={async () => {
        const ok = await fetch("/api/admin/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          redirect: "error",
        }).then((r) => r.ok, () => false)
        if (!ok) return "We couldn’t sign you out. Please try again."
        return forget()
      }}
    />
  )
}
