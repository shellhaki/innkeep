import { live } from "./live"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Icon } from "./icons"
import {
  catalog,
  kinds,
  namePattern,
  policy,
  regions,
  sizes,
  validName,
  type Kind,
  type Machine,
  type Workspace,
} from "./model"
import { AppIcon, servicePath, type Ask } from "./service"

export function Dialog({
  title,
  children,
  close,
}: {
  title: ReactNode
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>("input:not([type=radio])")?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onMouseDown={(e) => e.target === ref.current && close()}
    >
      <div className="body">
        <div className="title">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function NameField({
  label,
  value,
  change,
  taken,
}: {
  label: string
  value: string
  change: (value: string) => void
  taken: boolean
}) {
  return (
    <label className="field">
      {label}
      <input
        required
        name="name"
        pattern={namePattern}
        maxLength={32}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        aria-describedby="name-hint"
        aria-invalid={taken}
        value={value}
        onChange={(e) => change(e.target.value.toLowerCase())}
      />
      <small id="name-hint" role="status">
        {taken ? "That name is already in use." : "Lowercase letters, numbers and hyphens."}
      </small>
    </label>
  )
}

export function NewMachine({
  machines,
  close,
  save,
}: {
  machines: Machine[]
  close: () => void
  save: (machine: Machine) => void
}) {
  const [name, setName] = useState("")
  const [region, setRegion] = useState(regions[0]!)
  const [vcpu, setVcpu] = useState(2)
  const taken = machines.some((m) => m.name === name)
  return (
    <Dialog title="New machine" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!taken && validName(name)) save({ name, region, vcpu })
        }}
      >
        {live && <p>This creates a real machine billed to your linked Boxd account.</p>}
        <NameField label="Name" value={name} change={setName} taken={taken} />
        <fieldset className="options">
          <legend>Size</legend>
          {sizes.map((n) => (
            <label key={n}>
              <input type="radio" name="size" checked={vcpu === n} onChange={() => setVcpu(n)} />
              <strong>{n} vCPU</strong>
              <small>{n * 4} GiB</small>
            </label>
          ))}
        </fieldset>
        <fieldset className="options">
          <legend>Region</legend>
          {regions.map((r) => (
            <label key={r}>
              <input type="radio" name="region" checked={region === r} onChange={() => setRegion(r)} />
              <strong>{r}</strong>
            </label>
          ))}
        </fieldset>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={taken || !validName(name)}>
            Create machine
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function AddService({
  machine,
  names,
  close,
  save,
}: {
  machine: Machine
  names: string[]
  close: () => void
  save: (kind: Kind, name: string) => void
}) {
  function suggest(kind: Kind) {
    let name: string = kind
    for (let i = 2; names.includes(name); i++) name = `${kind}-${i}`
    return name
  }
  const [kind, setKind] = useState<Kind>("n8n")
  const [name, setName] = useState(() => suggest("n8n"))
  const app = catalog[kind]
  const taken = names.includes(name)
  return (
    <Dialog title={`Add a service to ${machine.name}`} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!taken && validName(name)) save(kind, name)
        }}
      >
        <fieldset className="keys">
          <legend className="sr-only">App</legend>
          {kinds.map((k) => (
            <label className="key" key={k}>
              <input
                type="radio"
                name="app"
                checked={kind === k}
                onChange={() => {
                  setKind(k)
                  if (name === suggest(kind)) setName(suggest(k))
                }}
              />
              <AppIcon kind={k} size={32} />
              <span>{catalog[k].title}</span>
            </label>
          ))}
        </fieldset>
        <div className="display about" aria-live="polite">
          <strong>{app.use}</strong>
          <span>
            {app.version} · about {app.memory} MB · {policy(kind).toLowerCase()}
          </span>
        </div>
        <NameField label="Service name" value={name} change={setName} taken={taken} />
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={taken || !validName(name)}>
            Install {app.title}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function Search({ work, close }: { work: Workspace; close: () => void }) {
  const [input, setInput] = useState("")
  const query = input.trim().toLowerCase()
  const machines = work.machines.filter((m) => (m.name + " " + m.region).toLowerCase().includes(query))
  const services = work.services.filter((s) =>
    [s.name, s.machine, catalog[s.kind].title].join(" ").toLowerCase().includes(query),
  )
  return (
    <Dialog title="Search" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          e.currentTarget.querySelector<HTMLAnchorElement>(".results a")?.click()
        }}
      >
        <input
          type="search"
          placeholder="Machine or service name…"
          aria-label="Search machines and services"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <ul className="results">
          {machines.map((m) => (
            <li key={m.name}>
              <a href={`/machines/${m.name}/services`} onClick={close}>
                <Icon name="machines" />
                {m.name}
                <small>Machine</small>
              </a>
            </li>
          ))}
          {services.map((s) => (
            <li key={servicePath(s)}>
              <a href={servicePath(s)} onClick={close}>
                <img src={"/" + catalog[s.kind].icon} alt="" width="18" height="18" />
                {s.name}
                <small>on {s.machine}</small>
              </a>
            </li>
          ))}
        </ul>
        {!machines.length && !services.length && <p>Nothing matches “{input}”.</p>}
      </form>
    </Dialog>
  )
}

type Confirmable = Exclude<Ask, { kind: "search" | "machine" }>

function copy(ask: Confirmable): { title: string; text: string; button: string; type?: string } {
  switch (ask.kind) {
    case "connect":
      return {
        title: "Connect a sample account",
        text: "This simulates a Boxd connection in this tab. Your real account and API keys aren’t involved.",
        button: "Connect",
      }
    case "reset":
    case "empty":
      return {
        title: ask.kind === "reset" ? "Restore the examples" : "Start from scratch",
        text: "This replaces every machine, service and activity record in this tab.",
        button: ask.kind === "reset" ? "Restore examples" : "Clear everything",
      }
    case "remove-machine":
      return {
        title: `Delete ${ask.machine.name}`,
        text: "The machine and its disk are deleted permanently.",
        button: "Delete machine",
        type: ask.machine.name,
      }
    case "remove":
      return {
        title: `Remove ${ask.service.name}`,
        text: `The service and its data are deleted permanently. ${ask.service.machine} keeps running.`,
        button: "Remove service",
        type: ask.service.name,
      }
    case "rehearse":
      return {
        title: `Test ${catalog[ask.service.kind].version} on a copy`,
        text: "All services on this machine pause briefly while the test copy is created. The copy uses a machine slot and may cost credits. You’ll have 24 hours to approve the upgrade once it passes.",
        button: "Start test",
      }
    case "apply":
      return {
        title: `Upgrade ${ask.service.name}`,
        text: "The service goes offline briefly. If the health check fails, Innkeep restores the checkpoint and discards anything written after it.",
        button: "Apply upgrade",
      }
    case "restore":
      return {
        title: "Simulate a failed upgrade",
        text: "The new version will fail its health check. Innkeep restores the checkpoint and discards anything written after it.",
        button: "Run simulation",
      }
  }
}

export function Confirm({
  ask,
  close,
  confirm,
}: {
  ask: Confirmable
  close: () => void
  confirm: (input: string) => void
}) {
  const [input, setInput] = useState("")
  const { title, text, button, type } = copy(ask)
  return (
    <Dialog title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!type || input === type) confirm(input)
        }}
      >
        <p>{text}</p>
        {type && (
          <label className="field">
            <span>
              Type <strong>{type}</strong> to confirm
            </span>
            <input
              name="confirm"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className={type ? "danger" : "primary"} disabled={!!type && input !== type}>
            {button}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
