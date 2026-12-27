import { Icon } from "./icons"
import { catalog, busy, policy, type Kind, type Service } from "./model"
import { Metrics } from "./metrics"

export function AppIcon({ kind }: { kind: Kind }) {
  return (
    <span className="app-icon">
      <img width="26" height="26" alt="" src={"/" + catalog[kind].icon} />
    </span>
  )
}

export function Status({ value }: { value: string }) {
  return (
    <span className="status" data-state={value}>
      {value === "Sleeping" ? <Icon name="moon" size={14} /> : <i />}
      {value}
    </span>
  )
}

export type Action =
  "delete" | "rehearse" | "apply" | "restore" | "reset" | "connect" | "new" | "replace" | "empty" | "search"

export function ServiceDetail({
  service: s,
  region,
  open,
}: {
  service: Service
  region: string
  open: (action: Action) => void
}) {
  const app = catalog[s.kind]
  const upgrade = s.version !== app.version
  return (
    <>
      <a className="return" href={"#Machines/" + s.machine}>
        <Icon name="back" size={16} /> {s.machine}
      </a>
      <div className="heading">
        <div className="identity">
          <AppIcon kind={s.kind} />
          <div>
            <h1>{s.name}</h1>
            <p>
              {app.title} · v{s.version}
            </p>
          </div>
        </div>
        <Status value={s.phase} />
      </div>
      {s.phase === "Starting" && (
        <div className="notice" role="status">
          Starting the service and checking app health…
        </div>
      )}
      <dl className="specs">
        <div>
          <dt>Machine</dt>
          <dd>
            <a href={"#Machines/" + s.machine}>
              {s.machine} <Icon name="right" size={14} />
            </a>
          </dd>
        </div>
        <div>
          <dt>Region</dt>
          <dd>{region}</dd>
        </div>
        <div>
          <dt>Access</dt>
          <dd>
            <Icon name="lock" size={15} />
            Private
          </dd>
        </div>
        <div>
          <dt>Idle policy</dt>
          <dd>{policy(s.kind)}</dd>
        </div>
      </dl>
      <section>
        <h2>Resource usage</h2>
        <p>Simulated samples · 5-second intervals</p>
        <Metrics services={[s]} />
      </section>
      <section id="upgrade">
        <h2>
          <Icon name="upgrade" /> Safe upgrades
        </h2>
        {s.phase === "Rehearsing" ? (
          <p role="status">Testing v{app.version} on a separate machine…</p>
        ) : s.phase === "Awaiting approval" ? (
          <>
            <p>
              Rehearsal passed. Approve v{app.version} before{" "}
              {new Date(s.changed + 86400000).toLocaleString()} local time.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => open("apply")}>
                Review upgrade
              </button>
              <button onClick={() => open("restore")}>Simulate failed upgrade</button>
            </div>
          </>
        ) : s.phase === "Applying" ? (
          <p role="status">Checkpoint saved. Applying the upgrade and testing health…</p>
        ) : !upgrade ? (
          <p>Up to date · v{app.version}</p>
        ) : (
          <>
            {s.phase === "Restored" && (
              <p className="notice">Health check failed. Restored v{s.version} from the checkpoint.</p>
            )}
            <p>Version {app.version} is available. Test it on a copy before changing your service.</p>
            <button className="action" disabled={busy(s)} onClick={() => open("rehearse")}>
              <Icon name="upgrade" />
              Rehearse upgrade
            </button>
          </>
        )}
      </section>
      <section className="pair">
        <div>
          <h2>
            <Icon name="trash" /> Delete service
          </h2>
          <p>
            {busy(s)
              ? "Finish the current operation before deleting."
              : "Removes only this service and its data. The machine and other services stay intact."}
          </p>
        </div>
        <button disabled={busy(s)} className="danger" onClick={() => open("delete")}>
          <Icon name="trash" />
          Delete
        </button>
      </section>
    </>
  )
}
