import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { Icon } from "./icons"

/** A listbox in the page's own style. The popover sits in the top layer, so a dialog never clips it. */
export function Select({
  label,
  value,
  options,
  change,
}: {
  label: string
  value: string
  options: { value: string; label: string; hint?: string }[]
  change: (value: string) => void
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: "", at: 0 })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const chosen = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )

  useLayoutEffect(() => {
    const menu = list.current!
    const place = () => {
      const box = trigger.current!.getBoundingClientRect()
      const below = innerHeight - box.bottom - 16
      const above = box.top - 16
      const height = Math.min(menu.scrollHeight, 336)
      const up = below < height && above > below
      menu.style.width = Math.max(box.width, 240) + "px"
      menu.style.maxHeight = Math.min(336, up ? above : below) + "px"
      menu.style.left = Math.max(8, Math.min(box.left, innerWidth - Math.max(box.width, 240) - 8)) + "px"
      menu.style.top = up ? "auto" : box.bottom + 6 + "px"
      menu.style.bottom = up ? innerHeight - box.top + 6 + "px" : "auto"
    }
    const toggled = (event: Event) => setOpen((event as ToggleEvent).newState === "open")
    menu.addEventListener("toggle", toggled)
    if (open) place()
    const outside = (event: Event) => {
      if (event.target instanceof Node && !trigger.current!.parentElement!.contains(event.target)) menu.hidePopover()
    }
    if (open) document.addEventListener("pointerdown", outside)
    window.addEventListener("resize", place)
    return () => {
      document.removeEventListener("pointerdown", outside)
      menu.removeEventListener("toggle", toggled)
      window.removeEventListener("resize", place)
    }
  }, [open])
  useLayoutEffect(() => {
    if (open) list.current!.children[active]?.scrollIntoView({ block: "nearest" })
  }, [open, active])

  function show() {
    setActive(chosen)
    setOpen(true)
    list.current!.showPopover()
  }
  function pick(index: number) {
    change(options[index]!.value)
    list.current!.hidePopover()
    trigger.current!.focus()
  }
  function press(e: KeyboardEvent) {
    const last = options.length - 1
    if (e.key === "Escape" && open) {
      // Close the menu only, not the dialog around it.
      e.preventDefault()
      e.stopPropagation()
      return list.current!.hidePopover()
    }
    if (e.key === "Tab") return open ? list.current!.hidePopover() : undefined
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) {
      e.preventDefault()
      if (!open) return show()
      if (e.key === "Enter" || e.key === " ") return pick(active)
      setActive(
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? last
            : Math.min(last, Math.max(0, active + (e.key === "ArrowDown" ? 1 : -1))),
      )
      return
    }
    if (e.key.length > 1 || e.metaKey || e.ctrlKey || e.altKey) return
    const { text, at } = typed.current
    const query = (Date.now() - at < 700 ? text : "") + e.key.toLowerCase()
    typed.current = { text: query, at: Date.now() }
    const match = options.findIndex((o) => o.label.toLowerCase().startsWith(query))
    if (match < 0) return
    if (!open) show()
    setActive(match)
  }

  return (
    <div className="select">
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + active : undefined}
        onClick={() => (open ? list.current!.hidePopover() : show())}
        onKeyDown={press}
      >
        <span>{options[chosen]!.label}</span>
        <Icon name="switch" size={15} />
      </button>
      <ul ref={list} id={id} role="listbox" aria-label={label} popover="manual">
        {options.map((o, i) => (
          <li
            key={o.value}
            id={id + i}
            role="option"
            aria-selected={i === chosen}
            data-active={i === active || undefined}
            onPointerMove={() => setActive(i)}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => pick(i)}
          >
            <span>{o.label}</span>
            {o.hint && <small>{o.hint}</small>}
            {i === chosen && <Icon name="check" size={15} />}
          </li>
        ))}
      </ul>
    </div>
  )
}
