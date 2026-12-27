import { useState, useRef, useEffect } from "react"
import { Dialog } from "./dialogs"
import { Icon } from "./icons"
import { Metrics } from "./metrics"
import { catalog, type Machine, type Workspace } from "./model"
import { AppIcon, Status } from "./service"

export function MachineDialog({
  machines,
  remove,
  close,
  save,
}: {
  machines: Machine[]
  remove: Machine | undefined
  close: () => void
  save: (machine: Machine) => void
}) {
  const [input, setInput] = useState("")
  const [region, setRegion] = useState("Amsterdam")
  const name = input.trim().toLowerCase()
  const duplicate = machines.some((m) => m.name === name)
  return (
    <Dialog title={remove ? "Delete machine" : "New machine"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (remove && input !== remove.name) return
          save(remove ?? { name, region })
        }}
      >
        <p>
          {remove ? (
            <>
              Type <strong>{remove.name}</strong> to delete this empty machine.
            </>
          ) : (
            "Create an empty machine in the sandbox. Add services once it’s ready."
          )}
        </p>
        <label>
          Machine name
          <input
            required
            pattern="[a-z0-9][a-z0-9\-]{0,30}[a-z0-9]"
            maxLength={32}
            autoCapitalize="none"
            autoComplete="off"
            placeholder={remove?.name ?? "my-machine"}
            value={input}
            onChange={(e) => setInput(e.target.value.toLowerCase())}
          />
        </label>
        {!remove && (
          <>
            <small role="status">
              {duplicate
                ? "This machine name is taken."
                : "Use 2–32 letters or numbers, with optional hyphens between them."}
            </small>
            <label>
              Region
              <select value={region} onChange={(e) => setRegion(e.target.value)}>
                <option>Amsterdam</option>
                <option>Frankfurt</option>
              </select>
            </label>
          </>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className={remove ? "danger" : "primary"}
            disabled={remove ? input !== remove.name : duplicate || !name}
          >
            {remove ? "Delete machine" : "Create machine"}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function Machines({
  work,
  machine,
  remove,
}: {
  work: Workspace
  machine: Machine
  remove: () => void
}) {
  const { machines, services } = work
  const hosted = services.filter((s) => s.machine === machine.name)
  const active = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [machine.name])
  const [filter, setFilter] = useState("")
  const visible = machines.filter((m) =>
    (m.name + " " + m.region).toLowerCase().includes(filter.toLowerCase().trim()),
  )
  const regions = new Set(machines.map((m) => m.region)).size
  const running = services.filter((s) => s.phase === "Running").length
  const updates = services.filter((s) => s.version !== catalog[s.kind].version)
  return (
    <>
      <div className="summary">
        <div>
          <span>
            <Icon name="Machines" size={16} />
            Machines
          </span>
          <strong>{machines.length}</strong>
          <small>
            {regions} {regions === 1 ? "region" : "regions"}
          </small>
        </div>
        <a href="#Services">
          <span>
            <Icon name="Services" size={16} />
            Services
          </span>
          <strong>{services.length}</strong>
          <small>{running} running</small>
        </a>
        <a href={updates.length ? "#Services/" + updates[0]!.name : "#Services"}>
          <span>
            <Icon name="upgrade" size={16} />
            Updates
          </span>
          <strong>{updates.length}</strong>
          <small>{updates.length ? "Review upgrades" : "Up to date"}</small>
        </a>
      </div>
      <div className="explorer">
        <div className="hosts">
          <label className="filter">
            <Icon name="search" size={16} />
            <input
              type="search"
              placeholder="Find a machine…"
              aria-label="Find a machine"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          <div className="hostlist">
            {visible.map((m) => {
              const count = services.filter((s) => s.machine === m.name).length
              return (
                <a
                  key={m.name}
                  ref={m.name === machine.name ? active : undefined}
                  href={"#Machines/" + m.name}
                  aria-current={m.name === machine.name ? "true" : undefined}
                >
                  <Icon name="Machines" />
                  <span>
                    {m.name}
                    <small>
                      {m.region} · {count} {count === 1 ? "service" : "services"}
                    </small>
                  </span>
                  <Icon name="right" size={15} />
                </a>
              )
            })}
            {!visible.length && (
              <button className="clear" onClick={() => setFilter("")}>
                No matches · Clear
              </button>
            )}
          </div>
        </div>
        <div className="inspector">
          <div className="pair hosttitle">
            <div>
              <h2>{machine.name}</h2>
              <small>{machine.region} · Private machine</small>
            </div>
            <a className="action primary" href={"#Templates/" + machine.name}>
              <Icon name="plus" size={16} />
              New service
            </a>
          </div>
          {hosted.length ? (
            <>
              <Metrics services={hosted} />
              <h3>
                Services <small className="count">{hosted.length}</small>
              </h3>
              {hosted.map((s) => (
                <a className="service-line" key={s.name} href={"#Services/" + s.name}>
                  <AppIcon kind={s.kind} />
                  <span>
                    {s.name}
                    <small>
                      {catalog[s.kind].title} · v{s.version}
                    </small>
                  </span>
                  <Status value={s.phase} />
                  <Icon name="right" size={16} />
                </a>
              ))}
            </>
          ) : (
            <div className="blank">
              <Icon name="Services" size={32} />
              <h3>Ready for your first service</h3>
              <p>Choose New service to install an app on this machine.</p>
              <button className="danger" onClick={remove}>
                <Icon name="trash" size={16} />
                Delete empty machine
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
