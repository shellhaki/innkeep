import { Address, OpenApp, type SubmitChange } from "./address"
import { live } from "./live"
import { Icon } from "./icons"
import { awake, busy, catalog, outdated, policy, type Kind, type Machine, type Service } from "./model"
import { Logs } from "./logs"
import { Panel, Row } from "./form"
import { Charts, RowUsage } from "./metrics"

export type Ask =
  | { kind: "search" }
  | { kind: "machine" }
  | { kind: "connect" | "reset" | "empty" }
  | { kind: "remove-machine"; machine: Machine }
  | { kind: "remove" | "rehearse" | "apply" | "restore"; service: Service }

export type Actions = {
  ask: (ask: Ask) => void
  start: (service: Service) => void
  stop: (service: Service) => void
}

export function AppIcon({ kind, size = 24 }: { kind: Kind; size?: number }) {
  return (
    <span className="app-icon">
      <img width={size} height={size} alt="" src={"/" + catalog[kind].icon} />
    </span>
  )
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

export function ServiceRow({ service: s, ask, start, stop }: { service: Service } & Actions) {
  const working = busy(s) || s.locked
  return (
    <li className="unit">
      <AppIcon kind={s.kind} />
      <div className="who">
        <a href={servicePath(s)}>{s.name}</a>
        <small>
          {catalog[s.kind].title} {s.version}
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

export function ServiceDetail({
  service: s,
  machine,
  submit,
  ask,
  start,
  stop,
}: { service: Service; machine: Machine; submit: SubmitChange } & Actions) {
  const working = busy(s) || s.locked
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
            </p>
          </div>
        </div>
        <div className="actions">
          <OpenApp s={s} />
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
      {live ? (
        <a className="button" href={"/machines/" + machine.name + "/usage"}>
          View machine usage
        </a>
      ) : (
        <Charts services={[s]} machine={machine} />
      )}
      <Logs key={servicePath(s)} service={s} />
      <div className="panels">
        <Address key={servicePath(s)} s={s} machine={machine} submit={submit} />
        <Panel title="Version">
          <div className="body">
            <Upgrade service={s} ask={ask} />
          </div>
        </Panel>
        <Panel title="Danger zone" danger>
          <Row
            label="Remove this service"
            hint={`Deletes ${s.name} and its data. ${machine.name} and its other services keep running.`}
          >
            <button className="danger" disabled={working} onClick={() => ask({ kind: "remove", service: s })}>
              Remove {s.name}
            </button>
          </Row>
        </Panel>
      </div>
    </>
  )
}
