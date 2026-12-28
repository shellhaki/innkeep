"use client"

import { lazy, Suspense, useEffect, useState } from "react"
import { live, SignIn, useRemote, Connect } from "./live"
import { Dialog, AddService, Confirm, NewMachine, Search } from "./dialogs"
import { Icon, type IconName } from "./icons"
import { MachineServices, MachineSettings, Machines } from "./machines"
import { Panel, Row, useTask, type Outcome } from "./form"
import { Charts, MemoryNotice, Scan, Steps } from "./metrics"
import type { Operate } from "./agents"
import { Switcher } from "./switcher"
import {
  advance,
  agents,
  busy,
  catalog,
  changeMachine,
  example,
  kinds,
  outcomes,
  parseRoute,
  progress,
  record,
  subject as about,
  tabs,
  type Agent,
  type Kind,
  type Machine,
  type Service,
  type Workspace as Work,
  wholeMachine,
} from "./model"
import { servicePath, type Actions, type Ask } from "./service"

// After a deploy an open page asks for a file that is gone, so load the new page instead.
const stale = () => {
  location.reload()
  return new Promise<never>(() => {})
}
const AddMachine = lazy(() => import("./add-machine").catch(stale))
const screens = () => import("./agents").catch(stale)
const ServiceDetail = lazy(async () => ({
  default: (await import("./service-detail").catch(stale)).ServiceDetail,
}))
const MachineAgents = lazy(async () => ({ default: (await screens()).MachineAgents }))
const AgentDetail = lazy(async () => ({ default: (await screens()).AgentDetail }))
const AddAgent = lazy(async () => ({ default: (await screens()).AddAgent }))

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
  const list = outcomes(events)
  if (!list.length) return <p className="notice">Nothing has happened here yet.</p>
  return (
    <ol className="events">
      {list.map((event, i) => (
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

function Settings({ work, ask, signOut }: { work: Work; ask: Actions["ask"]; signOut: () => Promise<void> }) {
  const { pending, run } = useTask()
  return (
    <>
      <div className="heading">
        <h1>Settings</h1>
      </div>
      <div className="panels">
        {live && (
          <Panel title="Account">
            <Row label="Email" hint="Sign-in codes are sent here.">
              {work.email}
            </Row>
            <Row label="This browser" hint="Sessions end after seven days.">
              <button disabled={pending} aria-busy={pending} onClick={() => void run(signOut)}>
                {pending && <i className="spinner" />}
                Sign out
              </button>
            </Row>
          </Panel>
        )}
        <Panel
          title="Boxd"
          text={
            live
              ? "Your machines run in, and are billed to, this account."
              : "This sandbox uses a sample account and stores no credentials."
          }
        >
          <Row
            label="Connection"
            hint={work.connected && live ? "The link to this Boxd account is permanent." : undefined}
          >
            <span className="status" data-state={work.connected ? "Online" : "Empty"}>
              <i />
              {work.connected ? "Connected" : "Not connected"}
            </span>
          </Row>
          {live ? (
            <Row
              label="API key"
              hint={work.connected ? "Stored encrypted and never shown again." : "Needed for Boxd machines."}
            >
              <button
                className={work.connected ? undefined : "primary"}
                onClick={() => ask({ kind: "connect" })}
              >
                {work.connected ? "Replace key" : "Connect Boxd"}
              </button>
            </Row>
          ) : (
            !work.connected && (
              <Row label="Sample account" hint="Needed for Boxd machines.">
                <button className="primary" onClick={() => ask({ kind: "connect" })}>
                  Connect
                </button>
              </Row>
            )
          )}
          <Row label="Billing" hint="Boxd sets and charges machine prices.">
            <a className="button" href="https://boxd.sh/pricing">
              Pricing <Icon name="external" size={15} />
            </a>
          </Row>
        </Panel>
        {!live && (
          <Panel title="Sandbox" text="Changes stay in this browser tab and never create a real machine.">
            <Row label="Start from scratch" hint="Clears every sample machine and service.">
              <button onClick={() => ask({ kind: "empty" })}>Clear</button>
            </Row>
            <Row label="Restore examples" hint="Replaces your changes with the original samples.">
              <button onClick={() => ask({ kind: "reset" })}>Restore</button>
            </Row>
          </Panel>
        )}
      </div>
    </>
  )
}

/** What the machine is doing now, or why its last job failed. */
function JobPanel({
  machine,
  services,
  activity,
  retry,
}: {
  machine: Machine
  services: Service[]
  activity: Work["activity"]
  retry: () => Promise<void>
}) {
  const { pending, run } = useTask()
  const { job } = machine
  const state = progress(machine, services, activity)
  if (!job || !state) return null
  const subject = about(machine)
  if (job.failed)
    return (
      <div className="job" data-failed role="alert">
        <div>
          <strong>{failed[job.op ?? job.action] ?? "The last action failed for"} {subject}</strong>
          <p>
            {job.action === "rehearse"
              ? "Upgrade recovery needs attention, so changes to this machine are locked."
              : (job.reason ?? "The last step failed. Check your Boxd account before you retry.")}
          </p>
        </div>
        {job.action !== "rehearse" && (
          <button className="primary" disabled={pending} aria-busy={pending} onClick={() => void run(retry)}>
            {pending && <i className="spinner" />}
            Retry
          </button>
        )}
      </div>
    )
  const waiting = services.find((s) => s.name === job.service && s.phase === "Awaiting approval")
  if (waiting)
    return (
      <div className="job">
        <div>
          <strong>The upgrade for {subject} passed its test</strong>
          <p>Approve it to update the live service.</p>
        </div>
        <a className="button" href={servicePath(waiting)}>
          Review
        </a>
      </div>
    )
  return (
    <div className="job" role="status">
      <div>
        <strong>{state.title}</strong>
        <p>{state.text}</p>
      </div>
      <Steps current={state.current} total={state.total} />
    </div>
  )
}

const failed: Record<string, string> = {
  resize: "Couldn’t resize",
  create: "Couldn’t set up",
  install: "Couldn’t install",
  start: "Couldn’t start",
  restart: "Couldn’t restart",
  stop: "Couldn’t stop",
  remove: "Couldn’t remove",
  delete: "Couldn’t delete",
  publish: "Couldn’t publish",
  bind: "Couldn’t add the domain to",
  check: "Couldn’t check the domain for",
  unbind: "Couldn’t remove the domain from",
  rehearse: "Couldn’t finish the upgrade for",
  update: "Couldn’t update",
  finish: "Couldn’t finish setup for",
  keys: "Couldn’t update SSH keys for",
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
        : s.phase === "Running" && !catalog[s.kind].keepAwake
          ? [s.changed + 900000]
          : [],
    )
    for (const m of work.machines) if (m.job?.until) deadlines.push(m.job.until)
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
      <main className="welcome loading" role="status">
        <div className="chassis">
          <div className="display boot">
            <Scan />
            <p>Loading your machines</p>
          </div>
        </div>
      </main>
    )

  const current = inside && work.machines.find((m) => m.name === inside.machine)
  // A failed size change leaves the machine available for other commands.
  const machine = current?.job?.action === "resize" && current.job.failed
    ? { ...current, job: undefined }
    : current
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
  const agent = machine?.agents?.find((a) => a.kind === inside?.agent)
  const missing =
    route.page === "missing" ||
    (!!machine?.memory && inside?.tab === "agents") ||
    (inside &&
      (!machine ||
        (inside.service && !adding && !service) ||
        (inside.agent && inside.agent !== "new" && !agent)))
  const base = machine && `/machines/${machine.name}`

  const close = () => setAsk(undefined)
  async function mutate(action: string, service?: string, confirm?: string, kind?: Kind): Promise<Outcome> {
    if (!machine || !base) return
    if (
      machine.job &&
      action !== "apply" &&
      action !== "retry" &&
      !(machine.job.failed && (action === "remove" || action === "delete"))
    )
      return "Another job is running on this machine."
    return remote.submit(
      { action, machine: machine.name, revision: machine.revision, service, confirm, kind },
      () => {
        close()
        if (action === "delete") go("/machines")
        if (action === "remove" || action === "install") go(base + "/services")
      },
    )
  }
  const operate: Operate = async (kind, op, extra) => {
    if (!machine || !base) return
    if (live)
      return remote.submit(
        { action: "agent", machine: machine.name, revision: machine.revision, agent: kind, op, ...extra },
        () => {
          if (op === "install") go(`${base}/agents/${kind}`)
          if (op === "remove") go(`${base}/agents`)
        },
      )
    const at = Date.now()
    const { title, version } = agents[kind]
    const change = (list: Agent[]): Agent[] =>
      op === "remove"
        ? list.filter((a) => a.kind !== kind)
        : op === "install"
          ? [...list, { kind, version, phase: "Running", configured: false }]
          : list.map((a) =>
              a.kind !== kind
                ? a
                : op === "stop"
                  ? { ...a, phase: "Stopped" }
                  : op === "finish"
                    ? { ...a, configured: true }
                    : { ...a, phase: "Running" },
            )
    if (op === "keys") return "SSH needs a real machine."
    setWork(
      (w) =>
        w && {
          ...w,
          machines: w.machines.map((m) => (m.name === machine.name ? { ...m, agents: change(m.agents ?? []) } : m)),
          activity: [{ name: title, machine: machine.name, text: `Agent ${op} complete`, at }, ...w.activity],
        },
    )
    if (op === "install") go(`${base}/agents/${kind}`)
    if (op === "remove") go(`${base}/agents`)
    return
  }
  /** For buttons outside a dialog, which have nowhere of their own to show a problem. */
  const act = async (action: string, service?: string) => {
    const problem = await mutate(action, service)
    if (problem) remote.fail(problem)
  }
  const update = (s: Service, phase: Service["phase"], text: string) =>
    setWork((w) => w && record(w, { ...s, phase, changed: Date.now() }, text, Date.now()))
  const actions: Actions = {
    ask: setAsk,
    start: (s) =>
      live
        ? void act(s.phase === "Stopped" ? "start" : "restart", s.name)
        : update(s, "Starting", s.phase === "Running" ? "Restarting" : "Starting"),
    stop: (s) => (live ? void act("stop", s.name) : update(s, "Stopped", "Stopped")),
  }

  function install(kind: Kind, name: string): Promise<Outcome> | Outcome {
    if (!work || !machine) return
    const now = Date.now()
    if (live) return mutate("install", name, undefined, kind)
    const { version } = catalog[kind]
    const created: Service = { machine: machine.name, kind, name, version, phase: "Starting", changed: now }
    setWork(record(work, created, "Installing", now))
    go(`/machines/${machine.name}/services`)
  }

  function confirm(input: string): Promise<Outcome> | Outcome {
    if (!work || !ask) return
    const now = Date.now()
    if (live) {
      if (ask.kind === "resize")
        return remote.submit({ action: "resize", machine: ask.machine.name, revision: ask.machine.revision, vcpu: ask.vcpu }, close)
      if (ask.kind === "remove-machine") return mutate("delete", undefined, input)
      if (ask.kind === "remove") return mutate("remove", ask.service.name, input)
      if (ask.kind === "rehearse" || ask.kind === "apply") return mutate(ask.kind, ask.service.name)
      return
    }
    close()
    switch (ask.kind) {
      case "resize":
        setWork({ ...work, machines: work.machines.map((m) => m.name === ask.machine.name
          ? { ...m, job: { action: "resize", vcpu: ask.vcpu, until: now + 4000 } } : m) })
        return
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
    ? tabs
        .filter((tab) => !machine?.memory || tab !== "agents")
        .map((tab) => ({
          href: `${base}/${tab}`,
          icon: tab,
          label: capital(tab),
          current: inside?.tab === tab,
          ...(tab === "services" && { count: hosted.length }),
          ...(tab === "agents" && { count: machine?.agents?.length ?? 0 }),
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
        <button aria-label="Search ⌘K" className="search" onClick={() => setAsk({ kind: "search" })}>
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
              <Switcher
                machine={machine}
                machines={work.machines}
                services={work.services}
                tab={inside!.tab}
                create={() => setAsk({ kind: "machine" })}
              />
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
      {remote.pending && (
        <div className="loadbar" role="status">
          <span className="sr-only">Sending your change</span>
        </div>
      )}
      <main id="content" tabIndex={-1}>
        {remote.error && (
          <div className="notice" role="alert">
            {remote.error}
            <button onClick={remote.refresh}>Refresh</button>
          </div>
        )}
        {current &&
          !(current.job?.action === "create" && !current.job.failed && inside?.tab === "services") && (
            <JobPanel
              machine={current}
              services={hosted}
              activity={work.activity}
              retry={() => act("retry")}
            />
          )}
        {unavailable && <p className="notice">Storage is unavailable. Refreshing clears your changes.</p>}
        {machine && service && (
          <a className="crumb" href={`${base}/services`}>
            <Icon name="back" size={15} />
            Services on {machine.name}
          </a>
        )}
        {machine && agent && (
          <a className="crumb" href={`${base}/agents`}>
            <Icon name="back" size={15} />
            Agents on {machine.name}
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
            <Suspense fallback={<p role="status">Loading…</p>}>
              <ServiceDetail
                section={inside.section ?? "logs"}
                submit={remote.submit}
                service={service}
                machine={machine}
                {...actions}
              />
            </Suspense>
          ) : agent ? (
            <Suspense fallback={<p role="status">Loading…</p>}>
              <AgentDetail
                key={machine.name + agent.kind}
                machine={current!}
                agent={agent}
                view={inside.view ?? "terminal"}
                operate={operate}
              />
            </Suspense>
          ) : inside.tab === "agents" ? (
            <Suspense fallback={<p role="status">Loading…</p>}>
              <MachineAgents machine={machine} services={hosted} />
            </Suspense>
          ) : inside.tab === "services" ? (
            <MachineServices machine={machine} services={hosted} activity={work.activity} {...actions} />
          ) : inside.tab === "settings" ? (
            <MachineSettings machine={machine} services={hosted} ask={setAsk} />
          ) : (
            <>
              <div className="heading">
                <h1>{capital(inside.tab)}</h1>
              </div>
              {inside.tab === "usage" ? (
                <>
                  <MemoryNotice machine={machine} services={hosted} />
                  <Charts services={hosted} machine={machine} />
                </>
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
          <Settings
            work={work}
            ask={setAsk}
            signOut={async () => {
              const problem = await remote.submit({}, () => location.replace("/machines"), "logout")
              if (problem) remote.fail(problem)
            }}
          />
        ) : (
          <Machines work={work} ask={setAsk} />
        )}
      </main>
      {ask?.kind === "search" ? (
        <Search work={work} close={close} />
      ) : ask?.kind === "machine" ? (
        live && !ask.boxd ? (
          <Suspense
            fallback={
              <Dialog title="Add machine" close={close}>
                <p role="status">Loading providers…</p>
              </Dialog>
            }
          >
            <AddMachine
              work={work}
              close={close}
              refresh={remote.refresh}
              boxd={() => setAsk(work.connected ? { kind: "machine", boxd: true } : { kind: "connect" })}
              open={(name) => {
                close()
                go("/machines/" + name + "/services")
              }}
            />
          </Suspense>
        ) : (
          <NewMachine
            machines={work.machines}
            close={close}
            save={(m): Promise<Outcome> | Outcome => {
              if (live)
                return remote.submit({ action: "create", ...m }, () => {
                  close()
                  go("/machines/" + m.name + "/services")
                })
              setWork(changeMachine(work, m, Date.now()))
              go(`/machines/${m.name}/services`)
            }}
          />
        )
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
      ) : inside?.agent === "new" && machine && !machine.memory ? (
        !machine.job &&
        !hosted.some((s) => wholeMachine.includes(s.kind)) && (
          <Suspense>
            <AddAgent machine={machine} operate={operate} close={() => go(`${base}/agents`)} />
          </Suspense>
        )
      ) : (
        adding &&
        machine &&
        !machine.job && (
          <AddService
            services={hosted}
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
