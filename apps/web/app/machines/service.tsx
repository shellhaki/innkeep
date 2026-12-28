import { useCards } from "./dialogs"
import { live } from "./live"
import { Icon } from "./icons"
import { awake, busy, catalog, outdated, type Kind, type Machine, type Service } from "./model"
import { RowUsage } from "./metrics"

export type Ask =
  | { kind: "search" }
  | { kind: "machine"; boxd?: boolean }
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

export function needsSetup(s: Service) {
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
