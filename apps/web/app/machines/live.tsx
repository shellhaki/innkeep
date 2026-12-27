import { useEffect, useRef, useState } from "react"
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
    let disposed = false
    async function update() {
      if (document.hidden) return
      try {
        const result = await fetch("/api/inventory", { cache: "no-store", redirect: "error" })
        if (!result.ok) throw new Error()
        const states = await result.json()
        if (!disposed) setStates(states)
      } catch {
        if (!disposed) setStates({})
      }
    }
    void update()
    const timer = setInterval(update, 60000)
    document.addEventListener("visibilitychange", update)
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [inventoryKey])
  async function submit(data: object, after: () => void, path = "workspace") {
    if (locked.current) return
    locked.current = true
    counter.current++
    setPending(true)
    setError("")
    try {
      await send(path, data)
      after()
      await refresh()
    } catch (e) {
      await refresh()
      setError(
        e instanceof Error && e.message === "409"
          ? "This action conflicts with the current machine state. Check the name and any jobs in progress."
          : "Couldn’t confirm the action. Check the current state before trying again.",
      )
    } finally {
      locked.current = false
      setPending(false)
    }
  }
  const machines = workspace?.machines.map((m) => ({
    ...m,
    status: m.remote ? (states[m.remote] ?? "unknown") : "pending",
  }))
  return {
    workspace: workspace && machines ? { ...workspace, machines } : workspace,
    error,
    pending,
    refresh,
    submit,
  }
}

export function SignIn() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function requestCode() {
    setPending(true)
    setError("")
    try {
      await send("code", { email })
      setSent(true)
    } catch (e) {
      setError(
        e instanceof Error && e.message === "429"
          ? "Please wait before requesting another code."
          : "Couldn’t send a code. Check your email address and try again.",
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <main className="welcome login">
      <img src="/innkeep.svg" width="116" height="29" alt="Innkeep" />
      <h1>{sent ? "Check your email" : "Sign in to Innkeep"}</h1>
      <p>
        {sent
          ? "Enter the six-digit code sent to " + email + ". It expires in 10 minutes."
          : "We’ll email you a sign-in code. New here? Your first sign-in creates your account."}
      </p>
      <form
        key={String(sent)}
        onSubmit={async (e) => {
          e.preventDefault()
          if (!sent) return requestCode()
          const code = new FormData(e.currentTarget).get("code")
          setPending(true)
          try {
            await send("verify", { email, code })
            location.reload()
          } catch {
            setError("That code is invalid or expired. Try again or request a new one.")
            setPending(false)
          }
        }}
      >
        {sent ? (
          <label className="field">
            Sign-in code
            <input
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              required
              autoFocus
            />
          </label>
        ) : (
          <label className="field">
            Email address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={pending} className="primary">
          {pending ? "Please wait…" : sent ? "Sign in" : "Send code"}
        </button>
        {sent && (
          <div className="actions">
            <button type="button" disabled={pending} onClick={requestCode}>
              Resend code
            </button>
            <button
              type="button"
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

export function Connect({ connected, close }: { connected: boolean; close: () => void }) {
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const apiKey = new FormData(form).get("key")
        setPending(true)
        try {
          await send("boxd", { apiKey, confirm: true }, "PUT")
          location.assign("/machines")
        } catch (e) {
          form.reset()
          setError(
            e instanceof Error && e.message === "409"
              ? "That account conflicts with an existing permanent link."
              : "Couldn’t connect. Check the key and try again.",
          )
          setPending(false)
        }
      }}
    >
      <p>
        {connected
          ? "Only a new key for the same Boxd account will work."
          : "This permanently links one Boxd account to your Innkeep account. You can replace its key later."}{" "}
        Creating machines can spend Boxd credits.
      </p>
      <label className="field">
        Boxd API key
        <input name="key" type="password" autoComplete="off" required pattern="bxd_[A-Za-z0-9_\-]+" />
      </label>
      <label>
        <input type="checkbox" required />{" "}
        {connected ? "I’m replacing the key for my linked account." : "I understand this link is permanent."}
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={pending}>
          {connected ? "Replace key" : "Link Boxd account"}
        </button>
      </div>
    </form>
  )
}
