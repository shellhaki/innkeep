import { useEffect, useRef, useState } from "react"
import type { AgentKind } from "../../../../packages/shared/agents"
import { Icon } from "./icons"
import { live } from "./live"

export type TerminalState = "connecting" | "connected" | "reconnecting" | "unavailable" | "signed-out" | "failed"
type Handle = {
  send: (text: string) => void
  connect: () => void
  control: () => void
  focus: () => void
  paste: (text: string) => void
  find: (text: string) => void
  zoom: (step: number) => void
  dispose: () => void
}
export type OpenTerminal = (box: HTMLElement, path: string, report: (state: TerminalState) => void) => Handle
type Action = "start" | "shell" | "onboard"
type Tab = { action: Action; session: number }

const limit = 6
let bundle: Promise<OpenTerminal> | undefined
function load() {
  return (bundle ??= (async () => {
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = "/terminal.css"
    document.head.append(link)
    const module: { open: OpenTerminal } = await import(/* turbopackIgnore: true */ new URL("/terminal.js", location.origin).href)
    return module.open
  })().catch((error) => {
    bundle = undefined
    throw error
  }))
}

const messages: Record<TerminalState, string> = {
  connecting: "Connecting…",
  connected: "Connected. Your work keeps running when you close this page.",
  reconnecting: "Connection lost. Reconnecting…",
  unavailable: "The agent isn’t running, or another change just finished. Try again in a moment.",
  "signed-out": "Your session ended. Sign in again.",
  failed: "Couldn’t load the terminal. Check your connection and try again.",
}
const keys: [label: string, text: string, name?: string][] = [
  ["Esc", "\u001b"],
  ["Tab", "\t"],
  ["↑", "\u001b[A", "Up"],
  ["↓", "\u001b[B", "Down"],
  ["←", "\u001b[D", "Left"],
  ["→", "\u001b[C", "Right"],
  ["Ctrl C", "\u0003"],
  ["Enter", "\r"],
]

function Screen({ path, shown, name }: { path: string; shown: boolean; name: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [handle, setHandle] = useState<Handle>()
  const [state, setState] = useState<TerminalState>("connecting")
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!live) return
    let current: Handle | undefined
    let disposed = false
    load().then(
      (open) => {
        if (disposed || !box.current) return
        current = open(box.current, path, setState)
        setHandle(current)
      },
      () => !disposed && setState("failed"),
    )
    return () => {
      disposed = true
      current?.dispose()
    }
  }, [path, round])
  useEffect(() => {
    if (shown) handle?.focus()
  }, [shown, handle])
  if (!live)
    return (
      <div className="screen" hidden={!shown}>
        <p>This sandbox has no real machine, so there is no terminal to open.</p>
      </div>
    )
  const stopped = state === "unavailable" || state === "signed-out" || state === "failed"
  return (
    <div className="screen" hidden={!shown}>
      <div className="xterm-box" role="group" aria-label={name + " terminal"}>
        <div ref={box} />
      </div>
      <div className="keybar" role="group" aria-label="Terminal keys">
        <button type="button" onClick={() => handle?.control()}>
          Ctrl
        </button>
        {keys.map(([label, text, spoken]) => (
          <button key={label} type="button" aria-label={spoken} onClick={() => handle?.send(text)}>
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void navigator.clipboard.readText().then((text) => handle?.paste(text), () => {})}
        >
          Paste
        </button>
      </div>
      <footer>
        <small role="status" data-state={state}>
          {messages[state]}
        </small>
        {stopped && (
          <button type="button" onClick={() => (handle ? handle.connect() : setRound(round + 1))}>
            Try again
          </button>
        )}
        <input
          type="search"
          aria-label="Find in terminal"
          placeholder="Find…"
          onKeyDown={(e) => e.key === "Enter" && handle?.find(e.currentTarget.value)}
        />
        <button type="button" className="icon" aria-label="Smaller text" onClick={() => handle?.zoom(-1)}>
          A−
        </button>
        <button type="button" className="icon" aria-label="Larger text" onClick={() => handle?.zoom(1)}>
          A+
        </button>
      </footer>
    </div>
  )
}

export function AgentTerminal({
  machine,
  agent,
  title,
  configured,
}: {
  machine: string
  agent: AgentKind
  title: string
  configured: boolean
}) {
  const [tabs, setTabs] = useState<Tab[]>([{ action: configured ? "start" : "onboard", session: 1 }])
  const [shown, show] = useState(0)
  const label = ({ action, session }: Tab) =>
    (action === "shell" ? "Shell" : action === "onboard" ? "Setup" : title) + (session > 1 ? " " + session : "")
  function add(action: Action) {
    const used = tabs.filter((t) => t.action === action).map((t) => t.session)
    const session = [1, 2, 3, 4, 5, 6].find((n) => !used.includes(n))
    if (!session || tabs.length >= limit) return
    setTabs([...tabs, { action, session }])
    show(tabs.length)
  }
  // Finishing setup opens the agent beside the setup tab.
  const finished = useRef(configured)
  useEffect(() => {
    if (configured && !finished.current && !tabs.some((t) => t.action === "start")) add("start")
    finished.current = configured
  }, [configured])
  return (
    <section className="agent-terminal" aria-label={title + " terminal"}>
      <header>
        {tabs.map((tab, i) => (
          <span key={tab.action + tab.session} data-current={i === shown || undefined}>
            <button type="button" aria-pressed={i === shown} onClick={() => show(i)}>
              {label(tab)}
            </button>
            {tabs.length > 1 && (
              <button
                type="button"
                className="icon"
                aria-label={`Close ${label(tab)}`}
                title="Close this tab. The session keeps running."
                onClick={() => {
                  setTabs(tabs.filter((t) => t !== tab))
                  show(Math.max(0, shown - (i <= shown ? 1 : 0)))
                }}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </span>
        ))}
        <button type="button" disabled={tabs.length >= limit} onClick={() => add("start")}>
          <Icon name="plus" size={14} />
          {title}
        </button>
        <button type="button" disabled={tabs.length >= limit} onClick={() => add("shell")}>
          <Icon name="plus" size={14} />
          Shell
        </button>
      </header>
      {tabs.map((tab, i) => (
        <Screen
          key={tab.action + tab.session}
          path={[machine, agent, tab.action, tab.session].join("/")}
          name={label(tab)}
          shown={i === shown}
        />
      ))}
    </section>
  )
}
