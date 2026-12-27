import { useEffect, useState, useLayoutEffect, useRef } from "react"
import { Address, Copy, OpenApp, type SubmitChange } from "./address"
import { useCards } from "./dialogs"
import { live } from "./live"
import { Icon } from "./icons"
import { sections, type Section, awake, busy, catalog, outdated, policy, type Kind, type Machine, type Service } from "./model"
import { Logs } from "./logs"
import { Panel, Row } from "./form"
import { Charts, RowUsage } from "./metrics"

export type Ask =
  | { kind: "search" }
  | { kind: "machine" }
  | { kind: "resize"; machine: Machine; vcpu: number }
  | { kind: "connect" | "reset" | "empty" }
  | { kind: "remove-machine"; machine: Machine }
  | { kind: "remove" | "rehearse" | "apply" | "restore"; service: Service }

export type Actions = {
  ask: (ask: Ask) => void
  start: (service: Service) => void
  stop: (service: Service) => void
}

export function AppIcon({ kind, size = 24, icon }: { kind: Kind; size?: number; icon?: string }) {
  if (!icon) return <InstalledIcon kind={kind} size={size} />
  return (
    <span className="app-icon">
      <img loading="lazy" width={size} height={size} alt="" src={"/" + icon} />
    </span>
  )
}

function InstalledIcon({ kind, size }: { kind: Kind; size: number }) {
  const { data } = useCards()
  return data ? <AppIcon kind={kind} size={size} icon={data[kind].icon} /> : <span className="app-icon">{catalog[kind].title[0]}</span>
}

export function Status({ value }: { value: string }) {
  return (
    <span className="status" data-state={value}>
      <i />
      {value}
    </span>
  )
}

export const servicePath = (s: Service) => `/machines/${s.machine}/services/${s.name}`

function needsSetup(s: Service) {
  return live && !s.ownerOnly && s.free && !s.published && (s.phase === "Running" || s.phase === "Restored")
}

export function ServiceRow({ service: s, ask, start, stop }: { service: Service } & Actions) {
  const working = busy(s) || s.locked
  return (
    <li className="unit">
      <AppIcon kind={s.kind} />
      <div className="who">
        <a href={servicePath(s)}>{s.name}</a>
        <small>
          {catalog[s.kind].title} {s.version}
          {needsSetup(s) && <em className="setup-marker">Admin setup needed</em>}
          {outdated(s) && <em>Update available</em>}
        </small>
      </div>
      <Status value={s.phase} />
      <RowUsage service={s} />
      <div className="tools">
        {awake(s) || working ? (
          <button className="icon" disabled={working} title="Stop" onClick={() => stop(s)}>
            <Icon name="stop" size={15} />
            <span className="sr-only">Stop {s.name}</span>
          </button>
        ) : (
          <button className="icon" disabled={s.phase === "Failed"} title="Start" onClick={() => start(s)}>
            <Icon name="play" size={15} />
            <span className="sr-only">Start {s.name}</span>
          </button>
        )}
        <button
          className="icon"
          disabled={working}
          title="Remove"
          onClick={() => ask({ kind: "remove", service: s })}
        >
          <Icon name="trash" size={16} />
          <span className="sr-only">Remove {s.name}</span>
        </button>
      </div>
    </li>
  )
}

function Upgrade({ service: s, ask }: { service: Service; ask: Actions["ask"] }) {
  const { version } = catalog[s.kind]
  if (s.phase === "Rehearsing") return <p role="status">Testing {version} on a separate copy…</p>
  if (s.phase === "Applying") return <p role="status">Checkpoint saved. Installing {version}…</p>
  if (s.phase === "Awaiting approval")
    return (
      <>
        <p>
          {version} passed on the copy. Approve it before {new Date(s.changed + 86400000).toLocaleString()}.
        </p>
        <div className="actions">
          <button className="primary" onClick={() => ask({ kind: "apply", service: s })}>
            Apply upgrade
          </button>
          {!live && <button onClick={() => ask({ kind: "restore", service: s })}>Simulate a failure</button>}
        </div>
      </>
    )
  if (!catalog[s.kind].previous) return <p>Version {s.version}. Upgrades are unavailable for this app.</p>
  if (!outdated(s)) return <p>{s.version} is the latest version.</p>
  return (
    <>
      {s.phase === "Restored" && (
        <p className="notice">The health check failed, so {s.version} was restored from its checkpoint.</p>
      )}
      <p>{version} is available. Test it on a copy first. The live service stays on its current version.</p>
      <div className="actions">
        <button
          disabled={s.locked || busy(s) || !awake(s)}
          onClick={() => ask({ kind: "rehearse", service: s })}
        >
          <Icon name="upgrade" size={16} />
          Test {version}
        </button>
      </div>
    </>
  )
}

function Credentials({ s }: { s: Service }) {
  const [password, show] = useState("")
  const [message, set] = useState("")
  useEffect(() => {
    if (!password) return
    const hide = () => show("")
    const timer = setTimeout(hide, 60000)
    window.addEventListener("pagehide", hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pagehide", hide)
    }
  }, [password])
  async function reveal() {
    set("Loading…")
    try {
      const response = await fetch("/api/credentials", {
        method: "POST", cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ machine: s.machine, service: s.name }),
      })
      if (!response.ok) throw Error()
      show((await response.json()).password)
      set("")
    } catch {
      set("Password unavailable. Check that the machine and app are running.")
    }
  }
  return <>
    <p>Sign in with this account, not your Innkeep email. Change the password afterwards.</p>
    <dl className="login-details">
      <dt>Username</dt>
      <dd><code>{s.adminUsername}</code><Copy value={s.adminUsername!} /></dd>
      <dt>Password</dt>
      <dd>
        <code>{password || "••••••••••••"}</code>
        {password ? <><Copy value={password} /><button onClick={() => show("")}>Hide</button></> :
          <button disabled={message === "Loading…"} onClick={reveal}>Show</button>}
      </dd>
    </dl>
    {message && <p role="status">{message}</p>}
  </>
}

function Private({ kind }: { kind: Service["kind"] }) {
  const note = useCards().data?.[kind].note
  return <p className="hint">Private. Only you can open this app.{note && " " + note}</p>
}

export function ServiceDetail({
  service: s,
  section,
  machine,
  submit,
  ask,
  start,
  stop,
}: { service: Service; section: Section; machine: Machine; submit: SubmitChange } & Actions) {
  const vault = s.kind === "vaultwarden"
  const working = busy(s) || s.locked
  const bar = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = bar.current!
    const selected = nav.querySelector<HTMLElement>("[aria-current]")!
    const reveal = () => {
      nav.scrollLeft = selected.offsetLeft - (nav.clientWidth - selected.offsetWidth) / 2
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [section])
  return (
    <>
      <div className="heading">
        <div className="identity">
          <AppIcon kind={s.kind} size={32} />
          <div>
            <h1>{s.name}</h1>
            <p className="meta">
              <Status value={s.phase} />
              <span>
                {catalog[s.kind].title} {s.version}
              </span>
              <span>{policy(s.kind)}</span>
              <a href={`/machines/${machine.name}/usage`}>Machine usage</a>
            </p>
          </div>
        </div>
        <div className="actions">
          {!needsSetup(s) && <OpenApp s={s} />}
          {awake(s) || working ? (
            <>
              <button disabled={working} onClick={() => start(s)}>
                <Icon name="restart" size={15} />
                Restart
              </button>
              <button disabled={working} onClick={() => stop(s)}>
                <Icon name="stop" size={14} />
                Stop
              </button>
            </>
          ) : (
            <button className="primary" disabled={s.phase === "Failed"} onClick={() => start(s)}>
              <Icon name="play" size={15} />
              Start
            </button>
          )}
        </div>
      </div>
      {needsSetup(s) && (
        <section className="setup" aria-labelledby="setup-title">
          <div>
            <h2 id="setup-title">{s.adminUsername ? "Your admin account" : vault ? "Create your vault" : "Set up your admin account"}</h2>
            {s.adminUsername ? <Credentials key={servicePath(s)} s={s} /> : vault ? <p>Register your account. Innkeep closes registration before making your vault public. Sign in after setup finishes.</p> : <p>Create the first administrator here before making the app public.</p>}
          </div>
          <OpenApp s={s} label={s.adminUsername ? "Open app" : vault ? "Create account" : "Set up admin account"} />
        </section>
      )}
      {s.ownerOnly && <Private kind={s.kind} />}
      {s.adminUsername && !needsSetup(s) && section !== "settings" && (
        <p className="meta first-login">
          <span>First sign-in: {s.adminUsername}</span>
          <a href={servicePath(s) + "/settings"}>Show password</a>
        </p>
      )}
      <nav ref={bar} className="service-tabs" aria-label="Service">
        {sections.map((name) => (
          <a key={name} aria-current={section === name ? "page" : undefined}
            href={servicePath(s) + (name === "logs" ? "" : "/" + name)}>
            {name[0]!.toUpperCase() + name.slice(1)}
            {name === "version" && outdated(s) && <i aria-label="Update available" role="img" />}
          </a>
        ))}
      </nav>
      {section === "logs" ? (
        <>
          {!live && <Charts services={[s]} machine={machine} />}
          <Logs key={servicePath(s)} service={s} />
        </>
      ) : (
        <div className="panels">
          {section === "domains" && <Address key={servicePath(s)} s={s} machine={machine} submit={submit} />}
          {section === "version" && <Panel title="Version">
            <div className="body">
              <Upgrade service={s} ask={ask} />
            </div>
          </Panel>}
          {section === "settings" && s.adminUsername && !needsSetup(s) && <Panel title="Initial admin account">
            <div className="body"><Credentials key={servicePath(s)} s={s} /></div>
          </Panel>}
          {section === "settings" && <Panel title="Danger zone" danger>
            <Row
              label="Remove this service"
              hint={`Deletes ${s.name} and its data. ${machine.name} and its other services keep running.`}
            >
              <button className="danger" disabled={working} onClick={() => ask({ kind: "remove", service: s })}>
                Remove {s.name}
              </button>
            </Row>
          </Panel>}
        </div>
      )}
    </>
  )
}
