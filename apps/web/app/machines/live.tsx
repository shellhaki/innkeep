import { ArrowUpRight, Check, Copy, Eye, EyeOff, KeyRound, Terminal } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Problem, Submit, useTask } from "./form"
import type { Workspace } from "./model"

export const live =
  typeof document !== "undefined" && document.getElementById("workspace")?.dataset.live === "true"

async function send(path: string, data: object, method = "POST") {
  const result = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    redirect: "error",
  })
  if (!result.ok) throw new Error(String(result.status))
}

export function useRemote() {
  const [workspace, setWorkspace] = useState<Workspace | null>()
  const [states, setStates] = useState<Record<string, string>>({})
  const [unreachable, setUnreachable] = useState(false)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const counter = useRef(0)
  const locked = useRef(false)
  async function refresh() {
    const id = ++counter.current
    try {
      const response = await fetch("/api/workspace", { cache: "no-store", redirect: "error" })
      if (!response.ok && response.status !== 401) throw new Error()
      const work = response.status === 401 ? null : await response.json()
      if (id === counter.current) {
        setWorkspace(work)
        setError("")
      }
    } catch {
      if (id === counter.current) setError("Unable to refresh your workspace. Check your connection.")
    }
  }
  useEffect(() => {
    if (!live) return
    void refresh()
    return () => {
      counter.current++
    }
  }, [])
  const active = workspace?.machines.some((m) => m.job && !m.job.failed)
  useEffect(() => {
    if (!live || !workspace) return
    const update = () => {
      if (!document.hidden && !locked.current) void refresh()
    }
    const timer = setInterval(update, active ? 4000 : 30000)
    document.addEventListener("visibilitychange", update)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [active, workspace?.email])
  const inventoryKey = workspace?.machines.map((m) => m.remote).join(",")
  useEffect(() => {
    if (!live || !inventoryKey) return
    const own = inventoryKey.includes("own-")
    let disposed = false
    let generation = 0
    async function update() {
      const current = ++generation
      if (document.hidden) {
        if (own)
          setStates((prev) =>
            Object.fromEntries(Object.entries(prev).filter(([id]) => !id.startsWith("own-"))),
          )
        return
      }
      try {
        const result = await fetch("/api/inventory", {
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
          redirect: "error",
        })
        if (!result.ok) throw new Error()
        const states = await result.json()
        if (disposed || current !== generation) return
        setStates(states)
        setUnreachable(false)
      } catch {
        if (disposed || current !== generation) return
        setStates({})
        setUnreachable(true)
      }
    }
    void update()
    const timer = setInterval(update, own ? 20000 : 60000)
    document.addEventListener("visibilitychange", update)
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [inventoryKey])
  /** Resolves to a message when the action was refused. */
  async function submit(data: object, after: () => void, path = "workspace"): Promise<string | undefined> {
    if (locked.current) return "Another change is still being sent. Try again in a moment."
    locked.current = true
    counter.current++
    setPending(true)
    setError("")
    try {
      await send(path, data)
      // Load the new state first, so the next page already knows about it.
      await refresh()
      after()
      return
    } catch (e) {
      await refresh()
      if (e instanceof Error && e.message === "422")
        return "This size has too little memory. Stop a service or choose a larger size."
      return e instanceof Error && e.message === "409"
        ? "This conflicts with the machine’s current state. Check the name and any job in progress."
        : "Innkeep couldn’t confirm the change. Check the current state before trying again."
    } finally {
      locked.current = false
      setPending(false)
    }
  }
  const machines = workspace?.machines.map((m) => ({
    ...m,
    status: m.remote
      ? (states[m.remote] ?? (unreachable ? (m.memory ? "offline" : "unknown") : "checking"))
      : "pending",
  }))
  return {
    workspace:
      workspace && machines
        ? {
            ...workspace,
            machines,
            services: workspace.services.map((s) => {
              const m = machines.find((m) => m.name === s.machine)
              if (!m?.memory) return s
              return {
                ...s,
                own: true,
                phase:
                  s.phase === "Running" && m.status !== "running"
                    ? m.status === "checking"
                      ? ("Checking" as const)
                      : ("Offline" as const)
                    : s.phase,
              }
            }),
          }
        : workspace,
    error,
    pending,
    refresh,
    submit,
    fail: setError,
  }
}

const cooldown = 60

export function SignIn() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState("")
  const [wait, setWait] = useState(0)
  const { pending, error, setError, run } = useTask()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!wait) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const request = () =>
    run(async () => {
      try {
        await send("code", { email })
        setSent(true)
        setCode("")
        setWait(cooldown)
        return ""
      } catch (e) {
        const status = e instanceof Error ? e.message : ""
        if (status === "429")
          return "Wait a minute before trying again. If you’ve made several requests, the hourly limit may apply."
        return status === "400"
          ? "Enter a valid email address."
          : "We couldn’t send your code. Please try again."
      }
    })
  const verify = (code: string) =>
    run(async () => {
      try {
        await send("verify", { email, code })
        location.reload()
        // Keep the button busy until the page reloads.
        return await new Promise<never>(() => {})
      } catch {
        setCode("")
        input.current?.focus()
        return "That code is wrong or expired. Try again or request a new one."
      }
    })

  return (
    <main className="login">
      <img src="/innkeep.svg" width="116" height="29" alt="Innkeep" />
      <form
        key={String(sent)}
        onSubmit={(e) => {
          e.preventDefault()
          void (sent ? verify(code) : request())
        }}
      >
        <h1>{sent ? "Check your email" : "Sign in"}</h1>
        <p>
          {sent ? (
            <>
              Enter the six-digit code sent to <strong>{email}</strong>. It expires in 10 minutes.
            </>
          ) : (
            "We’ll email you a sign-in code. Your first sign-in creates your account."
          )}
        </p>
        {sent ? (
          <label className="field">
            Sign-in code
            <span className="code" data-invalid={!!error || undefined}>
              <input
                ref={input}
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                required
                autoFocus
                readOnly={pending}
                value={code}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, "").slice(0, 6)
                  setCode(next)
                  setError("")
                  if (next.length === 6) void verify(next)
                }}
              />
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} aria-hidden="true" data-current={i === Math.min(code.length, 5) || undefined}>
                  {code[i]}
                </i>
              ))}
            </span>
          </label>
        ) : (
          <label className="field">
            Email address
            <input
              type="email"
              name="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              autoFocus
            />
          </label>
        )}
        <Problem>{error}</Problem>
        <Submit pending={pending} waiting={sent ? "Signing in" : "Sending code"}>
          {sent ? "Sign in" : "Send code"}
        </Submit>
        {sent && (
          <div className="again">
            <button type="button" className="link" disabled={pending || !!wait} onClick={request}>
              {wait ? `Resend in ${wait}s` : "Resend code"}
            </button>
            <button
              type="button"
              className="link"
              disabled={pending}
              onClick={() => {
                setSent(false)
                setError("")
              }}
            >
              Change email
            </button>
          </div>
        )}
      </form>
    </main>
  )
}

const command = "boxd auth keys create innkeep"

function KeyHelp() {
  const [status, setStatus] = useState("")
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(""), 4000)
    return () => clearTimeout(timer)
  }, [status])
  return (
    <div className="key-help">
      <strong>Create a key with the Boxd CLI</strong>
      <p>Sign in with <code>boxd auth login</code>, then run this in your terminal.</p>
      <div className="key-command">
        <Terminal size={16} aria-hidden="true" />
        <code>{command}</code>
        <button
          type="button"
          className="icon"
          aria-label="Copy command"
          title="Copy command"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(command)
              setStatus("Copied")
            } catch {
              setStatus("Select and copy the command manually.")
            }
          }}
        >
          {status === "Copied" ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <div className="key-alternative">or</div>
      <a href="https://app.boxd.sh/keys" target="_blank" rel="noopener noreferrer">
        Create a key on Boxd
        <ArrowUpRight size={16} aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <small role="status">{status || "Boxd shows the key only once. Paste it above."}</small>
    </div>
  )
}

export function Connect({ connected, close }: { connected: boolean; close: () => void }) {
  const { pending, error, run } = useTask()
  const [visible, setVisible] = useState(false)
  return (
    <form
      className="boxd-link"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const apiKey = new FormData(form).get("key")
        setVisible(false)
        void run(async () => {
          try {
            await send("boxd", { apiKey, confirm: true }, "PUT")
            location.assign("/machines")
            return await new Promise<never>(() => {})
          } catch (e) {
            form.reset()
            return e instanceof Error && e.message === "409"
              ? "That account conflicts with an existing permanent link."
              : "Couldn’t connect with that key. Check it and try again."
          }
        })
      }}
    >
      <p>
        {connected
          ? "Use a new key from the same Boxd account. Your machines and services will stay connected."
          : "Innkeep uses your encrypted key to manage machines and services. Creating machines can spend Boxd credits."}
      </p>
      <div className="field">
        <label htmlFor="boxd-key">Boxd API key</label>
        <div className="key-entry">
          <KeyRound size={18} aria-hidden="true" />
          <input
            id="boxd-key"
            name="key"
            type={visible ? "text" : "password"}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="bxd_…"
            required
            pattern="bxd_[A-Za-z0-9_\-]+"
            maxLength={512}
            title="Enter the full key starting with bxd_"
          />
          <button
            className="icon"
            type="button"
            aria-label={visible ? "Hide key" : "Show key"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      <KeyHelp />
      <label className="link-consent">
        <input type="checkbox" required />
        {connected ? "I’m replacing the key for my linked account." : "I understand this Boxd account link is permanent."}
      </label>
      <Problem>{error}</Problem>
      <div className="actions">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <Submit pending={pending} waiting="Checking the key">
          {connected ? "Replace key" : "Link Boxd account"}
        </Submit>
      </div>
    </form>
  )
}
