import { useEffect, useState } from "react"
import type { SubmitChange } from "./address"
import { CopyIcon } from "./address"
import { AgentTerminal } from "./agent-terminal"
import { Dialog } from "./dialogs"
import { Panel, Problem, Row, Submit, useTask } from "./form"
import { Icon } from "./icons"
import { live } from "./live"
import { agentKinds, agents, agentSections, catalog, wholeMachine, type Agent, type AgentKind, type AgentSection, type Machine, type Service } from "./model"
import { Status } from "./service"

type Operation = "install" | "start" | "stop" | "restart" | "update" | "remove" | "finish" | "keys"
export type Operate = (
  agent: AgentKind,
  op: Operation,
  extra?: { confirm?: string; add?: string; remove?: string },
) => ReturnType<SubmitChange>

export const agentPath = (machine: string, kind: AgentKind) => `/machines/${machine}/agents/${kind}`

function Mark({ kind, size = 24 }: { kind: AgentKind; size?: number }) {
  return (
    <span className="app-icon">
      <img loading="lazy" width={size} height={size} alt="" src={"/" + agents[kind].icon} />
    </span>
  )
}

const stale = (a: Agent) => a.phase !== "Starting" && a.version !== agents[a.kind].version

export function MachineAgents({ machine, services }: { machine: Machine; services: Service[] }) {
  const list = machine.agents ?? []
  const owner = services.find((s) => wholeMachine.includes(s.kind))
  if (owner)
    return (
      <div className="heading">
        <div>
          <h1>Agents</h1>
          <p>
            {catalog[owner.kind].title} needs {machine.name} to itself. <a href="/machines">Choose another machine</a> for
            agents.
          </p>
        </div>
      </div>
    )
  const add = `/machines/${machine.name}/agents/new`
  return (
    <>
      <div className="heading">
        <div>
          <h1>Agents</h1>
          <p>Coding agents and assistants that keep working on {machine.name} after you close this page.</p>
        </div>
        {!machine.job && (
          <a className="button primary" href={add}>
            <Icon name="plus" size={17} />
            Add agent
          </a>
        )}
      </div>
      {list.length ? (
        <ul className="rack">
          {list.map((a) => (
            <li className="unit agent" key={a.kind}>
              <Mark kind={a.kind} />
              <div className="who">
                <a href={agentPath(machine.name, a.kind)}>{agents[a.kind].title}</a>
                <small>
                  {agents[a.kind].maker} {a.version}
                  {!a.configured && a.phase === "Running" && <em>Sign-in needed</em>}
                  {stale(a) && <em>Update available</em>}
                </small>
              </div>
              <Status value={a.phase} />
            </li>
          ))}
        </ul>
      ) : (
        <a className="slot" href={add} aria-disabled={!!machine.job || undefined}>
          <Icon name="plus" size={22} />
          <strong>Install the first agent on {machine.name}</strong>
          <span>Codex, OpenClaw, Hermes and more</span>
        </a>
      )}
    </>
  )
}

export function AddAgent({ machine, operate, close }: { machine: Machine; operate: Operate; close: () => void }) {
  const [query, search] = useState("")
  const taken = machine.agents?.map((a) => a.kind) ?? []
  const results = agentKinds.filter((k) =>
    [agents[k].title, agents[k].maker, agents[k].description]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const [kind, choose] = useState(agentKinds.find((k) => !taken.includes(k)))
  const { pending, error, run } = useTask()
  const chosen = kind && results.includes(kind) ? agents[kind] : undefined
  return (
    <Dialog title={`Add an agent to ${machine.name}`} close={close}>
      <form
        className="installer"
        onSubmit={(e) => {
          e.preventDefault()
          if (kind && chosen) void run(() => operate(kind, "install"))
        }}
      >
        <div className="field">
          <input
            type="search"
            aria-label="Search agents"
            placeholder="Search agents"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <fieldset className="catalog">
          <legend className="sr-only">Agents</legend>
          {!results.length && <p role="status">No agents match. Try another search.</p>}
          {results.map((k) => (
            <label key={k}>
              <input
                type="radio"
                name="agent"
                disabled={taken.includes(k)}
                checked={kind === k}
                onChange={() => choose(k)}
              />
              <Mark kind={k} size={26} />
              <span>
                {agents[k].title}
                <small>{agents[k].description}</small>
              </span>
              <small>{taken.includes(k) ? "Installed" : agents[k].maker}</small>
            </label>
          ))}
        </fieldset>
        {chosen && (
          <>
            <p className="hint">{chosen.note}</p>
            <p className="hint">
              You sign in with your own account, under {chosen.maker}’s <a href={chosen.terms}>terms</a>. Running
              agents keep this machine awake.
            </p>
          </>
        )}
        <Problem>{error}</Problem>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <Submit pending={pending} disabled={!chosen} waiting="Starting install">
            Install {chosen?.title}
          </Submit>
        </div>
      </form>
    </Dialog>
  )
}

function InstallLog({ machine, kind, working }: { machine: string; kind: AgentKind; working: boolean }) {
  const [text, setText] = useState<string>()
  const [error, setError] = useState("")
  const [round, setRound] = useState(0)
  useEffect(() => {
    let disposed = false
    let timer = 0
    async function read() {
      const response = live
        ? await fetch(`/api/agent-logs/${machine}/${kind}`, { cache: "no-store", redirect: "error" }).catch(() => null)
        : Response.json({ text: "Container started" })
      const data = response?.ok ? await response.json() : null
      if (disposed) return
      if (data) setText(data.state === "asleep" ? "This machine is asleep." : (data.text ?? ""))
      setError(data ? "" : "Couldn’t read the log. Check that Boxd is reachable, then refresh.")
      if (working) timer = window.setTimeout(read, 4000)
    }
    void read()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [machine, kind, working, round])
  return (
    <section className="logs">
      <header>
        <h2>Install log</h2>
        <button type="button" className="icon" aria-label="Refresh log" onClick={() => setRound(round + 1)}>
          <Icon name="restart" size={16} />
        </button>
      </header>
      <Problem>{error}</Problem>
      <div className="lines" role="region" aria-label="Install log" tabIndex={0}>
        <pre>{text === undefined ? "Reading the log…" : text || "Nothing has been written yet."}</pre>
      </div>
      <small>What you type and see in the terminal is never written here.</small>
    </section>
  )
}

function Command({ children }: { children: string }) {
  return (
    <div className="key-command">
      <code>{children}</code>
      <CopyIcon value={children} label="Copy command" />
    </div>
  )
}

/** The same commands work in Terminal on macOS and Linux and in PowerShell on Windows. */
function KeyGuide({ open }: { open: boolean }) {
  return (
    <details className="ssh-guide" open={open}>
      <summary>{open ? "How to get your public key" : "Add another computer"}</summary>
      <ol>
        <li>
          <strong>Open a terminal on your computer</strong>
          <p>Use Terminal on macOS or Linux, or PowerShell on Windows.</p>
        </li>
        <li>
          <strong>Check for a key</strong>
          <Command>cat ~/.ssh/id_ed25519.pub</Command>
          <p>If you see a line that starts with ssh-ed25519, skip to step 4.</p>
        </li>
        <li>
          <strong>Create a key if you don’t have one</strong>
          <Command>ssh-keygen -t ed25519</Command>
          <p>
            Press Enter to accept the suggested file. A passphrase is optional. If it asks to overwrite a key, answer n.
            Then run step 2 again.
          </p>
        </li>
        <li>
          <strong>Paste the whole line below</strong>
          <p>Copy it from the file that ends in .pub. Never share the file without .pub, because that is your private key.</p>
        </li>
      </ol>
    </details>
  )
}

function Keys({ machine, kind, operate, blocked }: { machine: Machine; kind: AgentKind; operate: Operate; blocked: boolean }) {
  const { pending, error, run } = useTask()
  const [value, set] = useState("")
  const { endpoint, fingerprints = [] } = machine
  const command = endpoint && `ssh -t -p ${endpoint.port} agent@${endpoint.dns} ${kind}`
  return (
    <>
      <Panel title="Your own terminal" text="Use SSH from your computer. It opens the same sessions as the browser terminal.">
        {command ? (
          <>
            <ol className="ssh-guide">
              <li>
                <strong>Connect</strong>
                <Command>{command}</Command>
                <p>Run this on the computer that has your key. It opens {agents[kind].title}.</p>
              </li>
              <li>
                <strong>Check the host key the first time</strong>
                <p>
                  SSH shows a fingerprint. If it matches this one, type yes. If not, stop.
                  <code>{endpoint.fingerprint}</code>
                </p>
              </li>
              <li>
                <strong>Leave without stopping the agent</strong>
                <p>Close the window, or press Ctrl+B and then D. Run the same command to come back.</p>
              </li>
            </ol>
            <p className="hint">
              “Permission denied (publickey)” means this computer’s key isn’t in the list below.
            </p>
          </>
        ) : (
          <p>Add a public key below to turn on SSH. The command to connect then appears here. Passwords are never accepted.</p>
        )}
      </Panel>
      <Panel title="SSH keys" text={`These keys open every agent on ${machine.name}, never the machine itself.`}>
        {fingerprints.map((f) => (
          <Row key={f} label={<code>{f}</code>}>
            <button className="danger" disabled={blocked || pending} onClick={() => void run(() => operate(kind, "keys", { remove: f }))}>
              Remove
            </button>
          </Row>
        ))}
        {fingerprints.length < 10 && <KeyGuide open={!fingerprints.length} />}
        <form
          className="field ssh-key"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              const problem = await operate(kind, "keys", { add: value.trim() })
              if (!problem) set("")
              return problem && "That key wasn’t accepted. Paste one public key, such as the contents of ~/.ssh/id_ed25519.pub."
            })
          }}
        >
          <label htmlFor="ssh-key">Public key</label>
          <textarea
            id="ssh-key"
            rows={3}
            spellCheck={false}
            autoComplete="off"
            placeholder="ssh-ed25519 AAAA…"
            value={value}
            onChange={(e) => set(e.target.value)}
          />
          <Problem>{error}</Problem>
          <Submit pending={pending} disabled={blocked || !value.trim() || fingerprints.length >= 10} waiting="Adding key">
            Add key
          </Submit>
        </form>
      </Panel>
    </>
  )
}

function Remove({ kind, operate, close }: { kind: AgentKind; operate: Operate; close: () => void }) {
  const [input, set] = useState("")
  const { pending, error, run } = useTask()
  const { title } = agents[kind]
  return (
    <Dialog title={`Remove ${title}?`} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void run(() => operate(kind, "remove", { confirm: input }))
        }}
      >
        <p>
          This deletes the agent, its sign-in, its history and every file in its workspace. It can’t be undone. Push
          or copy your work first.
        </p>
        <label className="field">
          <span>
            Type <strong>{kind}</strong> to confirm
          </span>
          <input autoCapitalize="none" autoComplete="off" spellCheck={false} value={input} onChange={(e) => set(e.target.value)} />
        </label>
        <Problem>{error}</Problem>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <Submit danger pending={pending} disabled={input !== kind} waiting="Removing">
            Remove {title}
          </Submit>
        </div>
      </form>
    </Dialog>
  )
}

export function AgentDetail({
  machine,
  agent: a,
  view,
  operate,
}: {
  machine: Machine
  agent: Agent
  view: AgentSection
  operate: Operate
}) {
  const app = agents[a.kind]
  const { pending, error, run } = useTask()
  const [removing, setRemoving] = useState(false)
  const failed = !!machine.job?.failed && machine.job.agent === a.kind
  const blocked = pending || !!machine.job
  const act = (op: Operation) => void run(() => operate(a.kind, op))
  const path = agentPath(machine.name, a.kind)
  return (
    <>
      <div className="heading">
        <div className="identity">
          <Mark kind={a.kind} size={32} />
          <div>
            <h1>{app.title}</h1>
            <p className="meta">
              <Status value={failed ? "Failed" : a.phase} />
              <span>
                {app.maker} {a.version}
              </span>
              <span>{a.phase === "Stopped" ? "Lets the machine sleep" : "Keeps the machine awake"}</span>
              <a href={app.terms}>Terms</a>
            </p>
          </div>
        </div>
        <div className="actions">
          {a.phase === "Stopped" ? (
            <button className="primary" disabled={blocked} onClick={() => act("start")}>
              <Icon name="play" size={15} />
              Start
            </button>
          ) : (
            <>
              <button disabled={blocked || a.phase !== "Running"} onClick={() => act("restart")}>
                <Icon name="restart" size={15} />
                Restart
              </button>
              <button disabled={blocked || a.phase !== "Running"} onClick={() => act("stop")}>
                <Icon name="stop" size={14} />
                Stop
              </button>
            </>
          )}
        </div>
      </div>
      <Problem>{error}</Problem>
      {a.phase === "Running" && !a.configured && (
        <section className="setup sign-in" aria-labelledby="agent-setup">
          <div>
            <h2 id="agent-setup">Sign in to {app.title}</h2>
            <p>{app.note}</p>
          </div>
          <button className="primary" disabled={blocked} onClick={() => act("finish")}>
            I’m signed in
          </button>
        </section>
      )}
      <nav className="service-tabs" aria-label="Agent">
        {agentSections.map((name) => (
          <a
            key={name}
            aria-current={view === name ? "page" : undefined}
            href={path + (name === "terminal" ? "" : "/" + name)}
          >
            {name[0]!.toUpperCase() + name.slice(1)}
          </a>
        ))}
      </nav>
      {/* The terminal stays mounted, so changing tabs never drops the connection. */}
      <div hidden={view !== "terminal"}>
        {a.phase === "Running" ? (
          <AgentTerminal machine={machine.name} agent={a.kind} title={app.title} configured={a.configured} />
        ) : (
          <p className="notice">
            {a.phase === "Stopped" ? `Start ${app.title} to open its terminal.` : `The terminal opens when ${app.title} is running. The first install takes a few minutes.`}
          </p>
        )}
      </div>
      {view === "logs" && <InstallLog machine={machine.name} kind={a.kind} working={!!machine.job && !failed} />}
      {view === "connect" && (
        <div className="panels">
          {a.phase === "Running" ? (
            <Keys machine={machine} kind={a.kind} operate={operate} blocked={blocked} />
          ) : (
            <p className="notice">Start {app.title} to manage SSH access.</p>
          )}
        </div>
      )}
      {view === "settings" && (
        <div className="panels">
          <Panel title="Version">
            <Row label={a.version} hint={stale(a) ? "Updating restarts the agent. Your files and sign-in are kept." : "This is the latest version on Innkeep."}>
              {stale(a) && (
                <button className="primary" disabled={blocked || a.phase !== "Running"} onClick={() => act("update")}>
                  Update to {app.version}
                </button>
              )}
            </Row>
          </Panel>
          <Panel title="Danger zone" danger>
            <Row label="Remove this agent" hint={`Deletes ${app.title}, its sign-in and its workspace files.`}>
              <button className="danger" disabled={blocked && !failed} onClick={() => setRemoving(true)}>
                Remove {app.title}
              </button>
            </Row>
          </Panel>
        </div>
      )}
      {removing && <Remove kind={a.kind} operate={operate} close={() => setRemoving(false)} />}
    </>
  )
}
