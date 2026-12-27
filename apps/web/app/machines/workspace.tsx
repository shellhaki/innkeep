"use client"

import { useEffect, useState } from "react"
import { live, SignIn, useRemote, Connect } from "./live"
import { Dialog, AddService, Confirm, NewMachine, Search } from "./dialogs"
import { Icon, type IconName } from "./icons"
import { MachineServices, MachineSettings, Machines } from "./machines"
import { Charts } from "./metrics"
import {
  advance,
  busy,
  catalog,
  changeMachine,
  example,
  kinds,
  hostState,
  parseRoute,
  record,
  tabs,
  type Kind,
  type Service,
  type Workspace as Work,
} from "./model"
import { ServiceDetail, Status, type Actions, type Ask } from "./service"

const storage = "innkeep.preview.v2"
const empty: Work = { connected: false, machines: [], services: [], activity: [] }
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1)

function go(path: string) {
  history.pushState(null, "", path)
  window.dispatchEvent(new PopStateEvent("popstate"))
  window.scrollTo({ top: 0, behavior: "instant" })
}

function load(): Work {
  const saved = sessionStorage.getItem(storage)
  if (!saved) return example(Date.now())
  const work: Work = JSON.parse(saved)
  const valid =
    Array.isArray(work.activity) &&
    work.machines.every((m) => typeof m.name === "string" && Number.isFinite(m.vcpu)) &&
    work.services.every(
      (s) =>
        work.machines.some((m) => m.name === s.machine) &&
        kinds.includes(s.kind) &&
        Number.isFinite(s.changed),
    )
  if (!valid) throw new Error("Invalid sandbox")
  return work
}

function Events({ events, scoped }: { events: Work["activity"]; scoped?: boolean }) {
  if (!events.length) return <p className="notice">Nothing has happened here yet.</p>
  return (
    <ol className="events">
      {events.map((event, i) => (
        <li key={i}>
          <span>
            <strong>{event.name}</strong> {event.text}
          </span>
          {!scoped && event.machine && event.machine !== event.name && <small>on {event.machine}</small>}
          <time dateTime={new Date(event.at).toISOString()}>
            {new Date(event.at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </li>
      ))}
    </ol>
  )
}

function Settings({ work, ask }: { work: Work; ask: Actions["ask"] }) {
  return (
    <>
      <div className="heading">
        <h1>Settings</h1>
      </div>
      <section>
        <h2>Boxd account</h2>
        <div>
          <p>
            {work.connected
              ? "A sample account is connected. No credentials are stored."
              : "Connect the sample account to create machines."}
          </p>
          <div className="actions">
            {!work.connected && (
              <button className="primary" onClick={() => ask({ kind: "connect" })}>
                Connect sample account
              </button>
            )}
            <a className="button" href="https://boxd.sh/pricing">
              Boxd pricing <Icon name="external" size={15} />
            </a>
          </div>
        </div>
      </section>
      <section>
        <h2>Sandbox</h2>
        <div>
          <p>Your changes stay in this browser tab and never create a real machine.</p>
          <div className="actions">
            <button onClick={() => ask({ kind: "empty" })}>Start from scratch</button>
            <button onClick={() => ask({ kind: "reset" })}>Restore examples</button>
          </div>
        </div>
      </section>
    </>
  )
}

export default function Workspace() {
  const [sandbox, setWork] = useState<Work>()
  const remote = useRemote()
  const work = live ? remote.workspace : sandbox
  const [path, setPath] = useState("/machines")
  const [ask, setAsk] = useState<Ask>()
  const [error, setError] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const navigate = () => {
      setPath(location.pathname)
      setAsk(undefined)
    }
    // Plain clicks on workspace links change the view without reloading the static page.
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = e.target instanceof Element ? e.target.closest("a") : null
      if (!link || link.origin !== location.origin || link.hash) return
      if (parseRoute(link.pathname).page === "missing" || link.pathname === "/") return
      e.preventDefault()
      go(link.pathname)
      document.getElementById("content")?.focus({ preventScroll: true })
    }
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setAsk({ kind: "search" })
      }
    }
    navigate()
    try {
      if (!live) setWork(advance(load(), Date.now()))
    } catch {
      setError(true)
    }
    window.addEventListener("popstate", navigate)
    window.addEventListener("keydown", shortcut)
    document.addEventListener("click", click)
    return () => {
      window.removeEventListener("popstate", navigate)
      window.removeEventListener("keydown", shortcut)
      document.removeEventListener("click", click)
    }
  }, [])

  useEffect(() => {
    if (live || !work) return
    try {
      sessionStorage.setItem(storage, JSON.stringify(work))
    } catch {
      setUnavailable(true)
    }
    const deadlines = work.services.flatMap((s) =>
      busy(s)
        ? [s.changed + (s.phase === "Awaiting approval" ? 86400000 : 4000)]
        : s.phase === "Running" && s.kind === "memos"
          ? [s.changed + 900000]
          : [],
    )
    if (!deadlines.length) return
    const timer = window.setTimeout(
      () => setWork((w) => w && advance(w, Date.now())),
      Math.max(0, Math.min(...deadlines) - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [work])

  const route = parseRoute(path)
  const inside = route.page === "machine" ? route : undefined
  const title = inside
    ? `${inside.service && inside.service !== "new" ? inside.service : capital(inside.tab)} · ${inside.machine}`
    : capital(route.page)
  useEffect(() => {
    document.title = title + " · Innkeep"
  }, [title])

  if (live && work === null) return <SignIn />
  if (live && !work && remote.error)
    return (
      <main className="welcome">
        <p role="alert">{remote.error}</p>
        <button onClick={remote.refresh}>Retry</button>
      </main>
    )
  if (error)
    return (
      <main className="welcome">
        <h1>This sandbox couldn’t be loaded</h1>
        <p>Its saved data is damaged. Restoring the examples replaces it.</p>
        <button
          className="primary"
          onClick={() => {
            setError(false)
            setWork(example(Date.now()))
          }}
        >
          Restore examples
        </button>
      </main>
    )
  if (!work)
    return (
      <main className="welcome" role="status">
        <p>Loading machines…</p>
      </main>
    )

  const machine = inside && work.machines.find((m) => m.name === inside.machine)
  const hosted = machine
    ? work.services
        .filter((s) => s.machine === machine.name)
        .map((s) => ({
          ...s,
          locked:
            !!machine.job &&
            !(machine.job.failed && machine.job.action === "install" && machine.job.service === s.name),
        }))
    : []
  const adding = inside?.service === "new"
  const service = adding ? undefined : hosted.find((s) => s.name === inside?.service)
  const missing =
    route.page === "missing" || (inside && (!machine || (inside.service && !adding && !service)))
  const base = machine && `/machines/${machine.name}`

  const close = () => setAsk(undefined)
  function mutate(action: string, service?: string, confirm?: string, kind?: Kind) {
    if (!machine || !base) return
    if (
      machine.job &&
      action !== "apply" &&
      action !== "retry" &&
      !(machine.job.failed && (action === "remove" || action === "delete"))
    )
      return
    close()
    void remote.submit(
      { action, machine: machine.name, revision: machine.revision, service, confirm, kind },
      () => {
        if (action === "delete") go("/machines")
        if (action === "remove" || action === "install") go(base + "/services")
      },
    )
  }
  const update = (s: Service, phase: Service["phase"], text: string) =>
    setWork((w) => w && record(w, { ...s, phase, changed: Date.now() }, text, Date.now()))
  const actions: Actions = {
    ask: setAsk,
    start: (s) =>
      live
        ? mutate(s.phase === "Stopped" ? "start" : "restart", s.name)
        : update(s, "Starting", s.phase === "Running" ? "Restarting" : "Starting"),
    stop: (s) => (live ? mutate("stop", s.name) : update(s, "Stopped", "Stopped")),
  }

  function install(kind: Kind, name: string) {
    if (!work || !machine) return
    const now = Date.now()
    if (live) return mutate("install", name, undefined, kind)
    const { version } = catalog[kind]
    const created: Service = { machine: machine.name, kind, name, version, phase: "Starting", changed: now }
    setWork(record(work, created, "Installing", now))
    go(`/machines/${machine.name}/services`)
  }

  function confirm(input: string) {
    if (!work || !ask) return
    const now = Date.now()
    close()
    if (live) {
      if (ask.kind === "remove-machine") return mutate("delete", undefined, input)
      if (ask.kind === "remove") return mutate("remove", ask.service.name, input)
      if (ask.kind === "rehearse" || ask.kind === "apply") return mutate(ask.kind, ask.service.name)
      return
    }
    switch (ask.kind) {
      case "reset":
      case "empty":
        setWork(ask.kind === "reset" ? example(now) : empty)
        return go("/machines")
      case "connect":
        setWork({
          ...work,
          connected: true,
          activity: [{ name: "Boxd", machine: "", text: "Account connected", at: now }, ...work.activity],
        })
        return setAsk({ kind: "machine" })
      case "remove-machine":
        setWork(changeMachine(work, ask.machine, now, true))
        return go("/machines")
      case "remove":
        if (busy(ask.service)) return
        setWork(record(work, ask.service, "Removed", now, true))
        return go(`/machines/${ask.service.machine}/services`)
      case "rehearse":
        return update(ask.service, "Rehearsing", "Upgrade test started")
      case "apply":
        return update(ask.service, "Applying", "Checkpoint saved")
      case "restore":
        return update(ask.service, "Restored", "Health check failed, checkpoint restored")
    }
  }

  const links: { href: string; icon: IconName; label: string; current: boolean; count?: number }[] = base
    ? tabs.map((tab) => ({
        href: `${base}/${tab}`,
        icon: tab,
        label: capital(tab),
        current: inside.tab === tab,
        ...(tab === "services" && { count: hosted.length }),
      }))
    : (["machines", "activity", "settings"] as const).map((page) => ({
        href: "/" + page,
        icon: page,
        label: capital(page),
        current: route.page === page,
      }))

  return (
    <>
      <a
        className="skiplink"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById("content")?.focus()
        }}
      >
        Skip navigation
      </a>
      <aside>
        <a className="wordmark" href="/">
          <img alt="Innkeep" src="/innkeep.svg" width="112" height="28" />
        </a>
        <button aria-label="Search workspace" className="search" onClick={() => setAsk({ kind: "search" })}>
          <Icon name="search" size={16} />
          <span>Search</span>
          <kbd>⌘K</kbd>
        </button>
        <nav aria-label={machine ? machine.name : "Workspace"}>
          {machine && (
            <>
              <a className="up" href="/machines">
                <Icon name="back" size={16} />
                All machines
              </a>
              <label className="switcher">
                <span className="sr-only">Switch machine</span>
                <select
                  value={machine.name}
                  onChange={(e) => go(`/machines/${e.target.value}/${inside!.tab}`)}
                >
                  {work.machines.map((m) => (
                    <option key={m.name}>{m.name}</option>
                  ))}
                </select>
                <Status value={hostState(machine, hosted)} />
              </label>
            </>
          )}
          {links.map((link) => (
            <a key={link.href} href={link.href} aria-current={link.current ? "page" : undefined}>
              <Icon name={link.icon} size={17} />
              {link.label}
              {link.count !== undefined && <small>{link.count}</small>}
            </a>
          ))}
        </nav>
        <a className="sandbox" href="/settings">
          <Icon name={live ? "settings" : "sandbox"} />
          <span>
            {live ? "Account" : "Sandbox"}
            <small>
              {live ? work.email : work.connected ? "Sample data, no charges" : "No account connected"}
            </small>
          </span>
        </a>
      </aside>
      <main id="content" tabIndex={-1}>
        {remote.error && (
          <div className="notice" role="alert">
            {remote.error}
            <button onClick={remote.refresh}>Refresh</button>
          </div>
        )}
        {remote.pending && (
          <p className="notice" role="status">
            Submitting…
          </p>
        )}
        {machine && machine.job && (
          <div className="notice" role="status">
            {machine.job.failed
              ? machine.job.action === "rehearse"
                ? "Upgrade recovery requires attention. Further changes are locked."
                : "The last action failed. Check your Boxd account before retrying."
              : hosted.some((s) => s.phase === "Awaiting approval")
                ? "Review the upgrade on the service page."
                : "Machine job in progress · " + machine.job.action}
            {machine.job.action !== "rehearse" && (
              <button onClick={() => mutate("retry")}>{machine.job.failed ? "Retry" : "Check job"}</button>
            )}
          </div>
        )}
        {unavailable && <p className="notice">Storage is unavailable. Refreshing clears your changes.</p>}
        {machine && service && (
          <a className="crumb" href={`${base}/services`}>
            <Icon name="back" size={15} />
            Services on {machine.name}
          </a>
        )}
        {missing ? (
          <div className="welcome">
            <h1>Nothing at this address</h1>
            <p>The machine or service may have been removed.</p>
            <a className="button primary" href="/machines">
              Go to machines
            </a>
          </div>
        ) : machine && inside ? (
          service ? (
            <ServiceDetail service={service} machine={machine} {...actions} />
          ) : inside.tab === "services" ? (
            <MachineServices machine={machine} services={hosted} {...actions} />
          ) : inside.tab === "settings" ? (
            <MachineSettings machine={machine} services={hosted} ask={setAsk} />
          ) : (
            <>
              <div className="heading">
                <h1>{capital(inside.tab)}</h1>
              </div>
              {inside.tab === "usage" ? (
                <Charts remote={machine.remote} services={hosted} vcpu={machine.vcpu} />
              ) : (
                <Events scoped events={work.activity.filter((e) => e.machine === machine.name)} />
              )}
            </>
          )
        ) : route.page === "activity" ? (
          <>
            <div className="heading">
              <h1>Activity</h1>
            </div>
            <Events events={work.activity} />
          </>
        ) : route.page === "settings" ? (
          live ? (
            <>
              <div className="heading">
                <h1>Settings</h1>
              </div>
              <section>
                <h2>Account</h2>
                <div>
                  <p className="account-email">{work.email}</p>
                  <div className="actions">
                    <button onClick={() => remote.submit({}, () => location.replace("/machines"), "logout")}>
                      Sign out
                    </button>
                  </div>
                </div>
              </section>
              <section>
                <h2>Boxd</h2>
                <div>
                  <p>
                    {work.connected
                      ? "Permanently linked. You can replace the key for this account."
                      : "Connect Boxd before creating a machine."}
                  </p>
                  <div className="actions">
                    <button onClick={() => setAsk({ kind: "connect" })}>
                      {work.connected ? "Replace key" : "Connect Boxd"}
                    </button>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <Settings work={work} ask={setAsk} />
          )
        ) : (
          <Machines work={work} ask={setAsk} />
        )}
      </main>
      {ask?.kind === "search" ? (
        <Search work={work} close={close} />
      ) : ask?.kind === "machine" ? (
        <NewMachine
          machines={work.machines}
          close={close}
          save={(m) => {
            if (live) {
              close()
              void remote.submit({ action: "create", ...m }, () => go("/machines/" + m.name + "/services"))
              return
            }
            setWork(changeMachine(work, m, Date.now()))
            go(`/machines/${m.name}/services`)
          }}
        />
      ) : live && ask?.kind === "connect" ? (
        <Dialog
          title={
            <>
              <span className="link-marks" aria-hidden="true">
                <img src="/favicon.svg" alt="" width="44" height="44" />
                <img src="/boxd.svg" alt="" width="44" height="44" />
              </span>
              {work.connected ? "Replace Boxd key" : "Connect Boxd"}
            </>
          }
          close={close}
        >
          <Connect connected={work.connected} close={close} />
        </Dialog>
      ) : ask ? (
        <Confirm ask={ask} close={close} confirm={confirm} />
      ) : (
        adding &&
        machine &&
        !machine.job && (
          <AddService
            machine={machine}
            names={(live ? hosted : work.services).map((s) => s.name)}
            close={() => go(`${base}/services`)}
            save={install}
          />
        )
      )}
    </>
  )
}
