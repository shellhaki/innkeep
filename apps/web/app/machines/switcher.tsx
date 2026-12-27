import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { Icon } from "./icons"
import { hostState, type Machine, type Service, type Tab } from "./model"
import { Status } from "./service"

export function Switcher({
  machine,
  machines,
  services,
  tab,
  create,
}: {
  machine: Machine
  machines: Machine[]
  services: Service[]
  tab: Tab
  create: () => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const state = (m: Machine) =>
    hostState(
      m,
      services.filter((s) => s.machine === m.name),
    )
  const items = () => [...root.current!.querySelectorAll<HTMLElement>(".menu a, .menu button")]

  useEffect(() => {
    if (!open) return
    const current = root.current!.querySelector<HTMLElement>(".menu [aria-current]")
    current?.focus()
    const outside = (e: Event) => {
      if (e.target instanceof Node && !root.current!.contains(e.target)) setOpen(false)
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("focusin", outside)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("focusin", outside)
    }
  }, [open])

  function move(e: KeyboardEvent) {
    if (e.key === "Escape" && open) {
      setOpen(false)
      trigger.current!.focus()
      return
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return
    e.preventDefault()
    if (!open) return setOpen(true)
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : at + (e.key === "ArrowDown" ? 1 : -1)
    list[(next + list.length) % list.length]!.focus()
  }

  return (
    <div className="switcher" ref={root} onKeyDown={move}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="machine-menu"
        aria-label={`Switch machine, now ${machine.name}`}
        onClick={() => setOpen(!open)}
      >
        <span>
          <strong>{machine.name}</strong>
          <Status value={state(machine)} />
        </span>
        <Icon name="switch" size={16} />
      </button>
      {open && (
        <div className="menu" id="machine-menu">
          <ul>
            {machines.map((m) => (
              <li key={m.name}>
                <a
                  href={`/machines/${m.name}/${tab}`}
                  aria-current={m.name === machine.name || undefined}
                  onClick={() => {
                    setOpen(false)
                    trigger.current!.focus()
                  }}
                >
                  <span>
                    <strong>{m.name}</strong>
                    <small>
                      {m.region} · {m.vcpu} vCPU
                    </small>
                  </span>
                  <Status value={state(m)} />
                  {m.name === machine.name && <Icon name="check" size={16} />}
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              create()
            }}
          >
            <Icon name="plus" size={16} />
            New machine
          </button>
        </div>
      )}
    </div>
  )
}
