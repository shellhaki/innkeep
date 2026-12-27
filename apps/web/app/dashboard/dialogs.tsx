import { useEffect, useRef, type ReactNode } from "react"
import { AppIcon, type Action } from "./service"
import { Icon } from "./icons"
import { catalog, policy, type Kind, type Machine, type Service } from "./model"

export const pages = ["Machines", "Services", "Activity", "Settings"] as const

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector("input")?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-labelledby="dialog-title">
      <div className="pair">
        <h2 id="dialog-title">{title}</h2>
        <button aria-label="Close" className="plain" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

const titles = {
  new: "New service",
  search: "Search workspace",
  connect: "Connect Boxd",
  replace: "Replace connection",
  delete: "Delete service",
  reset: "Reset sandbox",
  empty: "Start from scratch",
  rehearse: "Rehearse upgrade",
  apply: "Apply upgrade",
  restore: "Test automatic rollback",
}

export function WorkspaceDialog({
  action,
  selected,
  service,
  services,
  close,
  input,
  setInput,
  machines,
  machine,
  confirm,
}: {
  action: Action
  selected: Kind | undefined
  service: Service | undefined
  services: Service[]
  close: () => void
  input: string
  setInput: (value: string) => void
  machines: Machine[]
  machine: Machine | undefined
  confirm: () => void
}) {
  const search = input.trim().toLowerCase()
  const hosts = machines.filter((m) => m.name.includes(search))
  const found = services.filter((s) => (s.name + " " + catalog[s.kind].title).toLowerCase().includes(search))
  return (
    <Dialog
      title={action === "new" && selected ? "Create " + catalog[selected].title : titles[action]}
      close={close}
    >
      {action === "search" ? (
        <>
          <input
            type="search"
            placeholder="Search machines, services and pages"
            aria-label="Search machines, services and pages"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <div className="results">
            {hosts.map((m) => (
              <a key={m.name} href={"#Machines/" + m.name} onClick={close}>
                <Icon name="Machines" />
                {m.name}
              </a>
            ))}
            {found.map((s) => (
              <a key={s.name} href={"#Services/" + s.name} onClick={close}>
                <AppIcon kind={s.kind} />
                {s.name}
              </a>
            ))}
            {pages
              .filter((p) => p.toLowerCase().includes(search))
              .map((p) => (
                <a key={p} href={"#" + p} onClick={close}>
                  <Icon name={p} />
                  {p}
                </a>
              ))}
            {!hosts.length && !found.length && !pages.some((p) => p.toLowerCase().includes(search)) && (
              <p>No matches. Try a different search.</p>
            )}
          </div>
        </>
      ) : (
        <>
          {action === "new" && selected && (
            <>
              <p>
                Preview {catalog[selected].title} v{catalog[selected].version} on{" "}
                <strong>{machine?.name}</strong>. {policy(selected)}. No credits will be spent.
              </p>
            </>
          )}
          {(action === "connect" || action === "replace") && (
            <p>Use a simulated Boxd connection in this tab. Your real account and API keys stay separate.</p>
          )}
          {action === "delete" && service && (
            <>
              <p>
                Type <strong>{service.name}</strong> to permanently remove this sample service and its data.
              </p>
              <input
                aria-label="Service name"
                autoComplete="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
            </>
          )}
          {(action === "empty" || action === "reset") && (
            <p>This replaces all sandbox machines, services and history in this tab.</p>
          )}
          {action === "rehearse" && (
            <p>
              Simulate briefly pausing containers and creating a private test copy. You’ll have 24 hours to
              approve after the checks pass.
            </p>
          )}
          {(action === "apply" || action === "restore") && (
            <p>
              Stop writes before proceeding. The service will be unavailable briefly. A rollback discards all
              writes after the checkpoint.{" "}
              {action === "restore"
                ? "This simulation fails the health check and restores the previous version."
                : ""}
            </p>
          )}
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button
              disabled={action === "delete" && input !== service?.name}
              className={action === "delete" ? "danger" : "primary"}
              onClick={confirm}
            >
              {action === "new"
                ? "Create service"
                : action === "connect"
                  ? "Use sample account"
                  : titles[action]}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
