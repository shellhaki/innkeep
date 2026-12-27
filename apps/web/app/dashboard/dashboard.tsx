"use client"

import { useEffect, useState } from "react"
import { Catalog } from "./catalog"
import { Machines, MachineDialog } from "./machines"
import { Inventory } from "./inventory"
import { Icon } from "./icons"

import {
  advance,
  busy,
  catalog,
  example,
  kinds,
  changeMachine,
  record,
  type Kind,
  type Service,
  type Workspace,
} from "./model"
import { ServiceDetail, type Action } from "./service"

import { WorkspaceDialog, pages } from "./dialogs"
const storage = "innkeep.preview.v1"
const empty: Workspace = { connected: false, machines: [], services: [], activity: [] }

function Events({ events }: { events: Workspace["activity"] }) {
  return events.length ? (
    <ul className="events">
      {events.map((event, i) => (
        <li key={i}>
          <Icon
            name={
              event.text.includes("sleep")
                ? "moon"
                : event.text.includes("Upgrade")
                  ? "upgrade"
                  : event.text.includes("started")
                    ? "success"
                    : "Activity"
            }
          />
          <span>
            {event.text} <b>{event.name}</b>
          </span>
          <time dateTime={new Date(event.at).toISOString()}>
            {new Date(event.at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })}
          </time>
        </li>
      ))}
    </ul>
  ) : (
    <p>New workspace activity will appear here.</p>
  )
}

export default function Dashboard() {
  const [work, setWork] = useState<Workspace>()
  const [route, setRoute] = useState("")
  const [action, setAction] = useState<Action>()
  const [selected, setSelected] = useState<Kind>()
  const [input, setInput] = useState("")
  const [editing, setEditing] = useState<"add" | "remove">()
  const [filter, setFilter] = useState("")
  const [menu, setMenu] = useState(false)
  const [error, setError] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    if (!menu) return
    const wide = matchMedia("(min-width: 901px)")
    const dismiss = () => setMenu(false)
    document.querySelector<HTMLElement>("nav [aria-current]")?.focus()
    wide.addEventListener("change", dismiss)
    return () => wide.removeEventListener("change", dismiss)
  }, [menu])
  function open(a: Action, kind?: Kind) {
    setSelected(kind)
    setInput("")
    setAction(a)
    setMenu(false)
  }
  useEffect(() => {
    function navigate() {
      setRoute(location.hash.slice(1))
      setMenu(false)
      setFilter("")
      setEditing(undefined)
      setAction(undefined)
      window.scrollTo({ top: 0, behavior: "instant" })
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setEditing(undefined)
        open("search")
      }
      if (e.key === "Escape") setMenu(false)
    }
    navigate()
    try {
      const saved = sessionStorage.getItem(storage)
      const initial: Workspace = saved ? JSON.parse(saved) : example(Date.now())
      if (!initial.machines) {
        initial.machines = initial.services.map((s) => ({
          name: s.name,
          region: s.kind === "uptime-kuma" ? "Frankfurt" : "Amsterdam",
        }))
        initial.services = initial.services.map((s) => ({ ...s, machine: s.name }))
      }
      if (
        !Array.isArray(initial.activity) ||
        !initial.services.every(
          (s) =>
            initial.machines.some((m) => m.name === s.machine) &&
            kinds.includes(s.kind) &&
            typeof s.name === "string" &&
            typeof s.version === "string" &&
            Number.isFinite(s.changed),
        )
      )
        throw new Error("Invalid sandbox")
      setWork(advance(initial, Date.now()))
    } catch {
      setError(true)
    }
    window.addEventListener("hashchange", navigate)
    window.addEventListener("keydown", shortcut)
    return () => {
      window.removeEventListener("hashchange", navigate)
      window.removeEventListener("keydown", shortcut)
    }
  }, [])

  useEffect(() => {
    if (!work) return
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

  if (error)
    return (
      <main className="center">
        <h1>Couldn’t load this sandbox</h1>
        <button
          onClick={() => {
            setError(false)
            setWork(example(Date.now()))
          }}
        >
          Restore sample data
        </button>
      </main>
    )
  if (!work)
    return (
      <main className="center" role="status">
        Loading workspace…
      </main>
    )
  const [view, id] = route.split("/")
  const page = pages.find((p) => p === view) ?? "Machines"
  const { services, connected, activity, machines } = work
  const service = page === "Services" ? services.find((s) => s.name === id) : undefined
  const machine = machines.find((m) => m.name === (service?.machine ?? id)) ?? (!id ? machines[0] : undefined)
  const query = filter.trim().toLowerCase()
  const matches = services.filter((s) =>
    [s.name, s.machine, s.phase, catalog[s.kind].title].join(" ").toLowerCase().includes(query),
  )
  const close = () => setAction(undefined)
  const create = (
    <button className="primary" onClick={() => (connected ? setEditing("add") : open("connect"))}>
      <Icon name="plus" size={16} />
      {connected ? "New machine" : "Connect Boxd"}
    </button>
  )
  function confirm() {
    if (!work || !action) return
    const now = Date.now()
    close()
    if (action === "reset" || action === "empty") {
      setWork(action === "reset" ? example(now) : empty)
      location.hash = "Machines"
    } else if (action === "connect" || action === "replace") {
      setWork({
        ...work,
        connected: true,
        activity: [
          { name: "Boxd", text: action === "connect" ? "Account connected" : "Connection replaced", at: now },
          ...activity,
        ],
      })
      if (action === "connect") setEditing("add")
    } else if (action === "new" && selected && connected && machine) {
      const name = selected + "-" + crypto.randomUUID().slice(0, 6)
      const s: Service = {
        name,
        machine: machine.name,
        kind: selected,
        version: catalog[selected].version,
        phase: "Starting",
        changed: now,
      }
      setWork(record(work, s, "Provisioning started", now))
      location.hash = "Services/" + name
    } else if (service) {
      if (action === "delete" && !busy(service) && input === service.name) {
        setWork(record(work, service, "Service deleted", now, true))
        location.hash = "Machines/" + service.machine
      } else if (action === "rehearse" && !busy(service)) {
        setWork(record(work, { ...service, phase: "Rehearsing", changed: now }, "Rehearsal started", now))
      } else if (service.phase === "Awaiting approval" && now < service.changed + 86400000) {
        if (action === "apply")
          setWork(record(work, { ...service, phase: "Applying", changed: now }, "Checkpoint saved", now))
        if (action === "restore")
          setWork(
            record(
              work,
              { ...service, phase: "Restored", changed: now },
              "Health check failed · checkpoint restored",
              now,
            ),
          )
      }
    }
  }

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
      <aside className={menu ? "visible" : ""} id="navigation">
        <a className="wordmark" href="/">
          <img alt="Innkeep" src="/innkeep.svg" width="112" height="28" />
        </a>
        <button className="search" onClick={() => open("search")}>
          <Icon name="search" size={16} />
          Search…<kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
        </button>
        <nav aria-label="Workspace">
          <small>Workspace</small>
          {pages.map((p) => (
            <a
              key={p}
              href={"#" + p}
              aria-current={page === p ? "page" : undefined}
              onClick={() => setMenu(false)}
            >
              <Icon name={p} size={17} />
              {p}
            </a>
          ))}
        </nav>
        <div className="bottom">
          <a href="/#faq">
            <Icon name="book" size={16} />
            Help center
            <Icon name="arrow" size={14} />
          </a>
          <a href="#Settings" onClick={() => setMenu(false)}>
            <Icon name="sandbox" />
            <span>
              Sandbox<small>{connected ? "Sample Boxd account" : "Disconnected"}</small>
            </span>
            <Icon name="sort" size={14} />
          </a>
        </div>
      </aside>
      {menu && <button className="veil" aria-label="Dismiss navigation" onClick={() => setMenu(false)} />}
      <div className="surface" inert={menu}>
        <header>
          <button
            className="hamburger plain"
            aria-label="Menu"
            aria-expanded={menu}
            aria-controls="navigation"
            onClick={() => setMenu(true)}
          >
            <Icon name="menu" />
          </button>
          <Icon name="box" size={17} />
          <span className="workspace-name">Personal workspace</span>
          <span>/</span>
          <a href={"#" + page}>{page}</a>
          <a className="badge" href="#Settings">
            Sandbox
          </a>
        </header>
        <main id="content" tabIndex={-1}>
          {unavailable && <p className="notice">Storage unavailable. Refreshing will clear your changes.</p>}
          {id && !(page === "Services" ? service : machine) ? (
            <div className="blank">
              <h1>Resource unavailable</h1>
              <a href="#Machines">Return to machines</a>
            </div>
          ) : service && machine ? (
            <ServiceDetail service={service} region={machine.region} open={open} />
          ) : view === "Templates" && machine ? (
            <>
              <a className="return" href={"#Machines/" + machine.name}>
                <Icon name="back" />
                {machine.name}
              </a>
              <div className="heading">
                <div>
                  <h1>New service</h1>
                  <p>
                    Choose an app to run on <strong>{machine.name}</strong> in {machine.region}.
                  </p>
                </div>
              </div>
              <Catalog choose={(kind) => open("new", kind)} />
            </>
          ) : (
            <>
              <div className="heading">
                <h1>{page}</h1>
                {page === "Machines" && machine && create}
              </div>
              {page === "Machines" &&
                (machine ? (
                  <Machines
                    key={machine.name}
                    work={work}
                    machine={machine}
                    remove={() => setEditing("remove")}
                  />
                ) : (
                  <div className="blank">
                    <Icon name="Machines" size={36} />
                    <h2>Create your first machine</h2>
                    <p>
                      {connected
                        ? "Add services to your machine from the template library."
                        : "Connect a sample Boxd account to create a machine. No key or credit required."}
                    </p>
                    {create}
                  </div>
                ))}
              {page === "Services" && (
                <>
                  <div className="pair list-title">
                    <label className="filter">
                      <Icon name="search" size={16} />
                      <input
                        type="search"
                        aria-label="Filter services"
                        placeholder="Find by service, machine or status"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      />
                    </label>
                    <a href="#Machines">
                      Open machines <Icon name="right" size={15} />
                    </a>
                  </div>
                  <Inventory matches={matches} filtered={!!filter} clear={() => setFilter("")} />
                </>
              )}
              {page === "Activity" && <Events events={activity} />}
              {page === "Settings" && (
                <>
                  <section className="pair">
                    <div>
                      <h2>
                        <Icon name="box" /> Boxd connection
                      </h2>
                      <p>
                        {connected
                          ? services.some(busy)
                            ? "Wait for active jobs to finish before replacing the connection."
                            : "Sample account connected. No credentials are stored."
                          : "Connect the example account to try creating machines."}
                      </p>
                    </div>
                    <button
                      disabled={services.some(busy)}
                      onClick={() => open(connected ? "replace" : "connect")}
                    >
                      {connected ? "Replace connection" : "Connect Boxd"}
                    </button>
                  </section>
                  <section>
                    <h2>
                      <Icon name="sandbox" /> Sandbox
                    </h2>
                    <p>
                      Changes stay in this browser tab. Start with an empty account or restore the three
                      example services.
                    </p>
                    <div className="actions">
                      <button onClick={() => open("empty")}>Start from scratch</button>
                      <button onClick={() => open("reset")}>Restore examples</button>
                    </div>
                  </section>
                  <section>
                    <h2>
                      <Icon name="disk" /> Hosting on Boxd
                    </h2>
                    <p>
                      Real accounts and billing are managed by Boxd. This preview never provisions a paid
                      machine.
                    </p>
                    <a className="action" href="https://boxd.sh/pricing">
                      Boxd pricing <Icon name="arrow" />
                    </a>
                  </section>
                </>
              )}
            </>
          )}
        </main>
      </div>
      {editing && (
        <MachineDialog
          machines={machines}
          remove={editing === "remove" ? machine : undefined}
          close={() => setEditing(undefined)}
          save={(m) => {
            const next = changeMachine(work, m, Date.now(), editing === "remove")
            if (next === work) return
            setWork(next)
            setEditing(undefined)
            location.hash = editing === "remove" ? "Machines" : "Machines/" + m.name
          }}
        />
      )}
      {action && (
        <WorkspaceDialog
          action={action}
          selected={selected}
          service={service}
          services={services}
          close={close}
          input={input}
          setInput={setInput}
          machines={machines}
          machine={machine}
          confirm={confirm}
        />
      )}
    </>
  )
}
