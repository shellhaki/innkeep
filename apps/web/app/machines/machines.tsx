import { live } from "./live"
import { Icon } from "./icons"
import { Panel, Row } from "./form"
import { SizePicker } from "./dialogs"
import { MemoryNotice, Display } from "./metrics"
import { catalog, hostState, outdated, type Machine, type Service, type Workspace } from "./model"
import { ServiceRow, Status, servicePath, AppIcon, type Actions } from "./service"

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`

type Activity = Workspace["activity"]

function MachineCard({
  machine,
  services,
  activity,
}: {
  machine: Machine
  services: Service[]
  activity: Activity
}) {
  const path = `/machines/${machine.name}/services`
  // Three keys fit a row. The last one always adds or shows the rest.
  const keys = services.slice(0, 2)
  const more = services.length - keys.length
  return (
    <li className="chassis">
      <div className="plate">
        <h2>
          <a href={path}>{machine.name}</a>
        </h2>
        <Status value={hostState(machine, services)} />
      </div>
      <Display machine={machine} services={services} activity={activity} />
      <div className="keys">
        {keys.map((s) => (
          <a className="key" key={s.name} href={servicePath(s)}>
            <AppIcon kind={s.kind} />
            <span>{s.name}</span>
            {outdated(s) && <b title="Update available" />}
          </a>
        ))}
        {machine.job ? (
          <a className="key" href={path}>
            View job
          </a>
        ) : more > 0 ? (
          <a className="key" href={path}>
            <strong>+{more}</strong>
            <span>more</span>
          </a>
        ) : (
          <a className="key add" href={path + "/new"} aria-label={`Add service to ${machine.name}`}>
            <Icon name="plus" size={20} />
            <span>Add service</span>
          </a>
        )}
      </div>
      <p className="engraving">
        <span>{machine.region}</span>
        <span>
          {machine.vcpu} vCPU / {machine.memory ? +(machine.memory / 1024).toFixed(1) : machine.vcpu * 4} GiB
        </span>
      </p>
    </li>
  )
}

export function Machines({ work, ask }: { work: Workspace; ask: Actions["ask"] }) {
  const { machines, services, connected } = work
  if (!machines.length)
    return (
      <div className="welcome">
        <img src="/compact.webp" alt="" width="360" height="300" />
        <h1>
          {live
            ? "Add your first machine"
            : connected
              ? "Create your first machine"
              : "Connect Boxd to begin"}
        </h1>
        <p>
          {live
            ? "Create a Boxd machine or connect a server you already have."
            : connected
              ? "A machine is a private computer in your Boxd account. Create one, then install the apps you want to host on it."
              : "This sandbox uses a sample account. It needs no API key and spends no credit."}
        </p>
        <button className="primary" onClick={() => ask({ kind: live || connected ? "machine" : "connect" })}>
          <Icon name="plus" size={17} />
          {live ? "Add machine" : connected ? "New machine" : "Connect sample account"}
        </button>
      </div>
    )
  const updates = services.filter(outdated).length
  return (
    <>
      <div className="heading">
        <div>
          <h1>Machines</h1>
          <p className="meta">
            <span>{count(machines.length, "machine")}</span>
            <span>{count(services.length, "service")}</span>
            {updates > 0 && <span>{count(updates, "update")} available</span>}
          </p>
        </div>
        <button className="primary" onClick={() => ask({ kind: "machine" })}>
          <Icon name="plus" size={17} />
          Add machine
        </button>
      </div>
      <ul className="fleet">
        {machines.map((m) => (
          <MachineCard
            key={m.name}
            machine={m}
            services={services.filter((s) => s.machine === m.name)}
            activity={work.activity}
          />
        ))}
      </ul>
    </>
  )
}

export function MachineServices({
  machine,
  services,
  activity,
  ...actions
}: { machine: Machine; services: Service[]; activity: Activity } & Actions) {
  const add = `/machines/${machine.name}/services/new`
  return (
    <>
      <div className="bay">
        <div className="front">
          <h1>{machine.name}</h1>
          <p className="meta">
            <Status value={hostState(machine, services)} />
            <span>{machine.region}</span>
            <span>
              {machine.vcpu} vCPU / {machine.memory ? +(machine.memory / 1024).toFixed(1) : machine.vcpu * 4}{" "}
              GiB
            </span>
          </p>
          <Display machine={machine} services={services} activity={activity} />
        </div>
        <img src="/unit.webp" alt="" width="640" height="640" />
      </div>
      <MemoryNotice machine={machine} services={services} />
      <div className="heading list">
        <h2>
          Services <small>{services.length}</small>
        </h2>
        {!machine.job && (
          <a className="button primary" href={add}>
            <Icon name="plus" size={17} />
            Add service
          </a>
        )}
      </div>
      {services.length ? (
        <ul className="rack">
          {services.map((s) => (
            <ServiceRow key={s.name} service={s} {...actions} />
          ))}
        </ul>
      ) : machine.job ? (
        <p className="slot waiting">
          {machine.job.failed
            ? "Retry setup before you add a service."
            : "You can add services when this finishes."}
        </p>
      ) : (
        <a className="slot" href={add}>
          <Icon name="plus" size={22} />
          <strong>Install the first service on {machine.name}</strong>
          <span>n8n, Uptime Kuma or Memos</span>
        </a>
      )}
    </>
  )
}

export function MachineSettings({
  machine,
  services,
  ask,
}: {
  machine: Machine
  services: Service[]
  ask: Actions["ask"]
}) {
  const { job } = machine
  const blocked = !!services.length || !!machine.agents?.length || (!!job && !(job.failed && job.action === "create"))
  return (
    <>
      <div className="heading">
        <h1>Settings</h1>
      </div>
      <div className="panels">
        {!machine.memory && (
          <Panel title="Size" text="Choose more or less memory for this machine.">
            <div className="body">
              <SizePicker
                vcpu={machine.vcpu}
                disabled={!!job}
                minimum={Math.max(0, ...services.map((s) => catalog[s.kind].minimum))}
                setVcpu={(vcpu) => ask({ kind: "resize", machine, vcpu })}
              />
            </div>
          </Panel>
        )}
        <Panel title="Hardware">
          <Row label="Name">{machine.name}</Row>
          {machine.memory ? (
            <>
              <Row label="CPU">{machine.vcpu} vCPU</Row>
              <Row label="Memory">{machine.memory} MiB</Row>
            </>
          ) : (
            <>
              <Row label="Region">{machine.region}</Row>
              <Row label="Disk">100 GB</Row>
            </>
          )}
        </Panel>
        <Panel title="Access">
          <Row
            label="Visitors"
            hint="Only you can set up each app. After setup, visitors use the app’s own sign-in."
          >
            App access
          </Row>
          {!machine.memory && (
            <Row label="Network" hint="Other machines in your account can’t reach this one.">
              Isolated
            </Row>
          )}
        </Panel>
        <Panel title="Danger zone" danger>
          <Row
            label={machine.memory ? "Disconnect this server" : "Delete this machine"}
            hint={
              services.length || machine.agents?.length
                ? `Remove ${[
                    services.length ? count(services.length, "service") : "",
                    machine.agents?.length ? count(machine.agents.length, "agent") : "",
                  ]
                    .filter(Boolean)
                    .join(" and ")} from ${machine.name} first.`
                : machine.memory
                  ? "Your server keeps running. To remove the connector offline, run sudo /opt/innkeep/uninstall."
                  : "The machine and its disk are deleted permanently."
            }
          >
            <button
              className="danger"
              disabled={blocked}
              onClick={() => ask({ kind: "remove-machine", machine })}
            >
              {machine.memory ? "Disconnect" : "Delete"} {machine.name}
            </button>
          </Row>
        </Panel>
      </div>
    </>
  )
}
