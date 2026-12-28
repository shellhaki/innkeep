import { pickerUrl } from "../../../../packages/shared/catalog"
import { reserved } from "../../../../packages/shared/names"
import { MemoryNotice } from "./metrics"
import { live } from "./live"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Problem, Submit, useTask, type Outcome } from "./form"
import { Icon } from "./icons"
import { Select } from "./select"
import {
  catalog,
  availableApps,
  kinds,
  policy,
  regions,
  sharing,
  sizes,
  validName,
  type Kind,
  type Machine,
  type Service,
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

const rule = "Use 2 to 32 lowercase letters, numbers or hyphens. Start and end with a letter or number."

export function NameField({
  label,
  value,
  change,
  taken,
  checked,
}: {
  label: string
  value: string
  change: (value: string) => void
  taken: boolean
  checked: boolean
}) {
  const [left, setLeft] = useState(false)
  const problem = taken
    ? "That name is already in use."
    : value === "new" || (label === "Service name" && reserved(value))
      ? "That name is reserved. Choose another name."
      : (checked || (left && value)) && !validName(value)
        ? rule
        : ""
  return (
    <label className="field">
      {label}
      <input
        name="name"
        maxLength={32}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        aria-describedby="name-hint"
        aria-invalid={!!problem}
        value={value}
        onBlur={() => setLeft(true)}
        onChange={(e) => change(e.target.value.toLowerCase().replace(/[\s_]/g, "-"))}
      />
      <small id="name-hint" role="status">
        {problem || "Lowercase letters, numbers and hyphens. It can’t be changed later."}
      </small>
    </label>
  )
}

/** Validates the name on submit and returns focus to it when it needs a change. */
export function useNamed(taken: boolean, name: string) {
  const [checked, setChecked] = useState(false)
  const task = useTask()
  function submit(e: FormEvent<HTMLFormElement>, save: () => Promise<Outcome> | Outcome) {
    e.preventDefault()
    setChecked(true)
    if (taken || !validName(name))
      return e.currentTarget.querySelector<HTMLInputElement>("[name=name]")?.focus()
    void task.run(save)
  }
  return { ...task, checked, submit }
}

export function SizePicker({
  vcpu,
  setVcpu,
  disabled,
  minimum = 0,
}: {
  vcpu: number
  setVcpu: (n: number) => void
  disabled?: boolean
  minimum?: number
}) {
  return (
    <fieldset className="options" disabled={disabled}>
      <legend className={disabled === undefined ? "" : "sr-only"}>Size</legend>
      {sizes.map((n) => (
        <label key={n}>
          <input
            type="radio"
            name="size"
            disabled={n * 4096 < minimum}
            checked={vcpu === n}
            onChange={() => setVcpu(n)}
          />
          <strong>{n} vCPU</strong>
          <small>{n * 4} GiB</small>
        </label>
      ))}
    </fieldset>
  )
}

export function NewMachine({
  machines,
  close,
  save,
}: {
  machines: Machine[]
  close: () => void
  save: (machine: Machine) => Promise<Outcome> | Outcome
}) {
  const [name, setName] = useState("")
  const [region, setRegion] = useState(regions[0]!)
  const [vcpu, setVcpu] = useState(2)
  const taken = machines.some((m) => m.name === name)
  const { pending, error, checked, submit } = useNamed(taken, name)
  return (
    <Dialog title="New machine" close={close}>
      <form noValidate onSubmit={(e) => submit(e, () => save({ name, region, vcpu }))}>
        <div className="display about spec">
          <strong>{name || "my-machine"}</strong>
          <span>
            {vcpu} vCPU · {vcpu * 4} GiB memory · 100 GB disk · {region}
          </span>
        </div>
        <NameField label="Name" value={name} change={setName} taken={taken && !pending} checked={checked} />
        <SizePicker vcpu={vcpu} setVcpu={setVcpu} />
        <fieldset className="options">
          <legend>Region</legend>
          {regions.map((r) => (
            <label key={r}>
              <input type="radio" name="region" checked={region === r} onChange={() => setRegion(r)} />
              <strong>{r}</strong>
              <small>{r === "New York" ? "United States" : "Germany"}</small>
            </label>
          ))}
        </fieldset>
        {live && (
          <p className="hint">
            Boxd bills this machine to your linked account. <a href="https://boxd.sh/pricing">See pricing</a>
          </p>
        )}
        <Problem>{error}</Problem>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <Submit pending={pending} waiting="Creating">
            Create machine
          </Submit>
        </div>
      </form>
    </Dialog>
  )
}

type InstallerProps = {
  machine: Machine
  services: Service[]
  names: string[]
  close: () => void
  save: (kind: Kind, name: string) => Promise<Outcome> | Outcome
}
type Picker = Record<Kind, { category: string; use: string; icon: string; beta: boolean; untested?: boolean; note?: string }>
let cards: Picker | undefined
let loading: Promise<Picker> | undefined
async function loadCards(): Promise<Picker> {
  const response = await fetch(pickerUrl)
  if (!response.ok) throw Error()
  const json = await response.json()
  if (!kinds.every(k => typeof json[k]?.category === "string" && typeof json[k]?.icon === "string")) throw Error()
  return cards = json
}
export function useCards() {
  const [data, set] = useState(cards)
  const [error, failed] = useState(false)
  useEffect(() => {
    if (cards) return set(cards)
    loading ??= loadCards().finally(() => { loading = undefined })
    loading.then(set, () => failed(true))
  }, [])
  return { data, error }
}

export function AddService(props: InstallerProps) {
  const { data, error } = useCards()
  if (!data) return <Dialog title="Add a service" close={props.close}>
    <p role="status">{error ? "Couldn’t load apps. Close and try again." : "Loading apps…"}</p>
  </Dialog>
  return <Installer {...props} cards={data} />
}

function Installer({
  cards,
  machine,
  services,
  names,
  close,
  save,
}: InstallerProps & { cards: Picker }) {
  const ordered = availableApps(machine).sort((a, b) => cards[a].category.localeCompare(cards[b].category))
  function suggest(kind: Kind) {
    let name: string = kind
    for (let i = 2; names.includes(name); i++) name = `${kind}-${i}`
    return name
  }
  const [kind, setKind] = useState<Kind>(ordered[0]!)
  const [name, setName] = useState(() => suggest(kind))
  const [query, search] = useState("")
  const [category, filter] = useState("")
  const results = ordered.filter((k) => {
    const c = cards[k]
    return (
      (!category || c.category === category) &&
      (catalog[k].title + " " + c.use).toLowerCase().includes(query.trim().toLowerCase())
    )
  })
  const selected = results.includes(kind)
  const app = catalog[kind]
  const small = app.minimum > (machine.memory ?? machine.vcpu * 4096)
  const alone = sharing(kind, machine, services)
  const blocked = small || !!alone
  const taken = names.includes(name)
  const { pending, error, checked, submit } = useNamed(taken || reserved(name), name)
  function choose(k: Kind) {
    setKind(k)
    if (name === suggest(kind)) setName(suggest(k))
  }
  return (
    <Dialog title={`Add a service to ${machine.name}`} close={close}>
      <form
        className="installer"
        noValidate
        onSubmit={(e) => {
          if (!selected || blocked) return e.preventDefault()
          submit(e, () => save(kind, name))
        }}
      >
        <div className="filters field">
          <input
            type="search"
            aria-label="Search apps"
            placeholder="Search apps"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Select
            label="Category"
            value={category}
            change={filter}
            options={[
              { value: "", label: "All categories", hint: String(ordered.length) },
              ...[...new Set(ordered.map((k) => cards[k].category))].sort().map((c) => ({
                value: c,
                label: c,
                hint: String(ordered.filter((k) => cards[k].category === c).length),
              })),
            ]}
          />
        </div>
        <fieldset className="catalog">
          <legend className="sr-only">Apps</legend>
          {!results.length && <p role="status">No apps match. Try another search or category.</p>}
          {results.map((k) => (
            <label key={k}>
              <input type="radio" name="app" checked={kind === k} onChange={() => choose(k)} />
              <AppIcon kind={k} size={26} icon={cards[k].icon} />
              <span>
                {catalog[k].title}
                {cards[k].beta && <span className="beta"> {cards[k].untested ? "Untested" : "Beta"}</span>}
                <small>{cards[k].use}</small>
              </span>
              <small>{catalog[k].memory ? catalog[k].memory + " MiB" : "Unmeasured"}</small>
            </label>
          ))}
        </fieldset>
        {results.length > 0 && !selected && <p role="status">Select an app to continue.</p>}
        {selected &&
          (alone ? (
            <p role="status">
              {alone} <a href="/machines">Choose another machine</a>
            </p>
          ) : small ? (
            <p role="status">
              {app.title} needs at least {app.minimum / 1024} GiB.{" "}
              {!machine.memory && <a href={`/machines/${machine.name}/settings`}>Change size</a>}
            </p>
          ) : (
            <>
              <small>
                {app.title} {app.version}
                {!machine.memory && " · " + policy(kind)}
              </small>
              {cards[kind].untested && (
                <p className="hint">Not tested on Innkeep yet. It stays private: only you can open it.</p>
              )}
              {cards[kind].note && <p className="hint">{cards[kind].note}</p>}
              <MemoryNotice machine={machine} services={services} adding={kind} />
            </>
          ))}
        <NameField
          label="Service name"
          value={name}
          change={setName}
          taken={taken && !pending}
          checked={checked}
        />
        <Problem>{error}</Problem>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <Submit pending={pending} disabled={!selected || blocked} waiting="Starting install">
            Install {selected && app.title}
          </Submit>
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
                <AppIcon kind={s.kind} size={18} />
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
    case "resize":
      return {
        title: `Change memory from ${ask.machine.vcpu * 4} to ${ask.vcpu * 4} GiB?`,
        text: "All services go offline for a minute or so while the machine restarts. Your data is kept. Boxd usage costs change with size.",
        button: "Change size",
      }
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
      if (ask.machine.memory)
        return {
          title: `Disconnect ${ask.machine.name}`,
          text: "Your server keeps running. If it’s offline, run sudo /opt/innkeep/uninstall on the server to remove the connector.",
          button: "Disconnect",
          type: ask.machine.name,
        }
      return {
        title: `Delete ${ask.machine.name}`,
        text: "The machine and its disk are deleted permanently.",
        button: "Delete machine",
        type: ask.machine.name,
      }
    case "remove":
      return {
        title: `Remove ${ask.service.name}`,
        text: `The service and its data are deleted permanently.${ask.service.sites ? " So is everything you deployed with it." : ""} ${ask.service.machine} keeps running.`,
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
  confirm: (input: string) => Promise<Outcome> | Outcome
}) {
  const [input, setInput] = useState("")
  const { pending, error, run } = useTask()
  const { title, text, button, type } = copy(ask)
  return (
    <Dialog title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!type || input === type) void run(() => confirm(input))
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
        <Problem>{error}</Problem>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <Submit
            pending={pending}
            waiting={type ? "Deleting" : "Starting"}
            danger={!!type}
            disabled={!!type && input !== type}
          >
            {button}
          </Submit>
        </div>
      </form>
    </Dialog>
  )
}
