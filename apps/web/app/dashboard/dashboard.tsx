"use client"

import { useEffect, useState } from "react"
import { Catalog } from "./catalog"
import { Fleet } from "./fleet"
import { Inventory } from "./inventory"
import { Icon } from "./icons"
import { Metrics } from "./metrics"
import {
  advance,
  busy,
  catalog,
  example,
  kinds,
  policy,
  record,
  type Kind,
  type Service,
  type Workspace,
} from "./model"
import { ServiceDetail, Status, type Action } from "./service"

import { WorkspaceDialog, pages } from "./dialogs"
const storage = "innkeep.preview.v1"
const empty: Workspace = { connected: false, services: [], activity: [] }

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
  const [mapView, setMapView] = useState(false)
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
      setMapView(false)
      setAction((current) => (current === "search" ? current : undefined))
      window.scrollTo({ top: 0, behavior: "instant" })
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        open("search")
      }
      if (e.key === "Escape") setMenu(false)
    }
    navigate()
    try {
      const saved = sessionStorage.getItem(storage)
      const initial: Workspace = saved ? JSON.parse(saved) : example(Date.now())
      if (
        !Array.isArray(initial.activity) ||
        !initial.services.every(
          (s) =>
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
  const page = pages.find((p) => p === view) ?? "Overview"
  const { services, connected, activity } = work
  const service = services.find((s) => s.name === id)
  const updates = services.filter((s) => catalog[s.kind].version !== s.version)
  const query = filter.trim().toLowerCase()
  const matches = services.filter((s) =>
    [s.name, s.phase, catalog[s.kind].title, catalog[s.kind].region].join(" ").toLowerCase().includes(query),
  )
  const choose = (kind: Kind) => open(connected ? "new" : "connect", kind)
  const close = () => setAction(undefined)
  const newService = (
    <button className="primary" onClick={() => open(connected ? "new" : "connect")}>
      <Icon name="plus" />
      {connected ? "New service" : "Connect Boxd"}
    </button>
  )

  function confirm() {
    if (!work || !action) return
    const now = Date.now()
    close()
    if (action === "reset" || action === "empty") {
      setWork(action === "reset" ? example(now) : empty)
      location.hash = "Overview"
    } else if (action === "connect" || action === "replace") {
      setWork({
        ...work,
        connected: true,
        activity: [
          { name: "Boxd", text: action === "connect" ? "Account connected" : "Connection replaced", at: now },
          ...activity,
        ],
      })
      if (selected) open("new", selected)
    } else if (action === "new" && selected && connected) {
      const name = selected + "-" + crypto.randomUUID().slice(0, 6)
      const s: Service = {
        name,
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
        location.hash = "Services"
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

  const overview = page === "Overview"
  const machines = page === "Machines"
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
      <header className="top">
        <div className="bar">
          <a className="wordmark" href="/">
            <img alt="Innkeep" src="/innkeep.svg" width="120" height="30" />
          </a>
          <nav aria-label="Workspace" className={menu ? "visible" : ""} id="navigation">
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
          <button className="search" aria-label="Search workspace" onClick={() => open("search")}>
            <Icon name="search" size={17} />
            <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
          </button>
          <a className="badge" href="#Settings" onClick={() => setMenu(false)}>
            <Icon name="sandbox" size={15} />
            Sandbox
          </a>
          <button
            className="hamburger plain"
            aria-label={menu ? "Close menu" : "Menu"}
            aria-expanded={menu}
            aria-controls="navigation"
            onClick={() => setMenu(!menu)}
          >
            <Icon name={menu ? "close" : "menu"} size={21} />
          </button>
        </div>
      </header>
      {menu && <button className="veil" aria-label="Dismiss navigation" onClick={() => setMenu(false)} />}
      <div className="surface" inert={menu}>
        <main id="content" tabIndex={-1}>
          {unavailable && <p className="notice">Storage unavailable. Refreshing will clear your changes.</p>}
          {id && !service ? (
            <div className="blank">
              <h1>Service unavailable</h1>
              <a href="#Services">Return to services</a>
            </div>
          ) : service && machines ? (
            <>
              <a className="return" href="#Machines">
                <Icon name="back" size={16} /> Machines
              </a>
              <div className="heading">
                <h1>{service.name}</h1>
                <Status value={service.phase} />
              </div>
              <dl className="specs">
                <div>
                  <dt>Region</dt>
                  <dd>{catalog[service.kind].region}</dd>
                </div>
                <div>
                  <dt>Isolation</dt>
                  <dd>Private</dd>
                </div>
                <div>
                  <dt>Template</dt>
                  <dd>{catalog[service.kind].title}</dd>
                </div>
                <div>
                  <dt>Idle policy</dt>
                  <dd>{policy(service.kind)}</dd>
                </div>
              </dl>
              <section>
                <h2>Machine metrics</h2>
                <p>Simulated samples · 5-second intervals</p>
                <Metrics service={service} />
              </section>
              <a className="action" href={"#Services/" + service.name}>
                Manage service <Icon name="right" />
              </a>
            </>
          ) : service ? (
            <ServiceDetail service={service} open={open} />
          ) : (
            <>
              <div className="heading">
                <div>
                  <h1>{page}</h1>
                  <p>
                    {overview
                      ? "Explore your workspace with sample data. No charges."
                      : machines
                        ? "Isolated machines in your sample Boxd account."
                        : page === "Templates"
                          ? "Choose an app to run on its own private machine."
                          : page === "Services"
                            ? "Manage your private apps and upgrades."
                            : page === "Activity"
                              ? "Recent changes in this tab · Local time."
                              : "Manage your sample connection and workspace."}
                  </p>
                </div>
                {(overview || machines || page === "Services") && newService}
              </div>
              {!connected && page !== "Settings" && (
                <div className="notice">
                  Connect a sample Boxd account to try provisioning. No API key required.
                </div>
              )}
              {overview && <Fleet services={services} connected={connected} />}
              <div className={overview ? "overview-grid" : "page-body"}>
                {(overview || machines || page === "Services") && (
                  <div className="service-list">
                    <div className="pair list-title">
                      {overview ? (
                        <>
                          <h2>
                            Services <small className="count">{services.length}</small>
                          </h2>
                          <a href="#Services">
                            View all <Icon name="forward" size={14} />
                          </a>
                        </>
                      ) : (
                        <>
                          <label className="filter">
                            <Icon name="search" size={16} />
                            <input
                              type="search"
                              aria-label="Filter inventory"
                              placeholder="Filter by name, app, region or status"
                              value={filter}
                              onChange={(e) => setFilter(e.target.value)}
                            />
                          </label>
                          <div className="views" role="group" aria-label="Inventory view">
                            <button aria-pressed={!mapView} onClick={() => setMapView(false)}>
                              <Icon name="list" size={16} />
                              List
                            </button>
                            <button aria-pressed={mapView} onClick={() => setMapView(true)}>
                              <Icon name="map" size={16} />
                              Map
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {mapView && matches.length > 0 ? (
                      <Fleet services={matches} machines={machines} connected={connected} />
                    ) : (
                      <Inventory
                        key={page}
                        matches={matches}
                        machines={machines}
                        filtered={!!filter}
                        clear={() => setFilter("")}
                      />
                    )}
                    {updates.length > 0 && !machines && !overview && !mapView && !query && (
                      <a className="update" href={"#Services/" + updates[0]!.name}>
                        <Icon name="upgrade" size={16} />
                        {updates[0]!.phase === "Awaiting approval"
                          ? "Review rehearsal"
                          : "Upgrade available"}{" "}
                        · {updates[0]!.name}
                        <Icon name="right" size={16} />
                      </a>
                    )}
                  </div>
                )}
                {page === "Templates" && <Catalog choose={choose} />}
                {(overview || page === "Activity") && (
                  <section>
                    <div className="pair">
                      <h2>{overview ? "Recent activity" : "Workspace history"}</h2>
                      {overview && (
                        <a href="#Activity">
                          View all <Icon name="forward" size={14} />
                        </a>
                      )}
                    </div>
                    <Events events={overview ? activity.slice(0, 4) : activity} />
                  </section>
                )}
              </div>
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
                          : "Connect the example account to try creating services."}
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
        <footer>
          <a href="/">
            <img src="/innkeep.svg" width="94" height="24" alt="Innkeep home" />
          </a>
          <span>Sandbox · Changes stay in this tab</span>
          <a href="https://boxd.sh/pricing">
            Boxd pricing <Icon name="arrow" size={14} />
          </a>
          <a href="/#faq">
            Help <Icon name="arrow" size={14} />
          </a>
        </footer>
      </div>
      {action && (
        <WorkspaceDialog
          action={action}
          selected={selected}
          service={service}
          services={services}
          close={close}
          input={input}
          setInput={setInput}
          choose={choose}
          confirm={confirm}
        />
      )}
    </>
  )
}
