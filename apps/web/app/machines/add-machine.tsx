import { useEffect, useRef, useState } from "react"
import { Dialog, NameField, useNamed } from "./dialogs"
import { Select } from "./select"
import { Problem, Submit } from "./form"
import type { Workspace } from "./model"

export default function AddMachine({
  work,
  close,
  boxd,
  refresh,
  open,
}: {
  work: Workspace
  close: () => void
  boxd: () => void
  refresh: () => Promise<void>
  open: (name: string) => void
}) {
  const [provider, choose] = useState(work.connected ? "boxd" : "own")
  const [name, change] = useState("")
  const [code, setCode] = useState("")
  const [copied, copy] = useState(false)
  const [expired, expire] = useState(false)
  const command = useRef<HTMLElement>(null)
  const taken = work.machines.some((m) => m.name === name)
  const { pending, error, checked, submit, setError } = useNamed(taken, name)
  const latest = useRef(refresh)
  latest.current = refresh
  useEffect(() => {
    if (!code) return
    command.current?.focus()
    const timer = setInterval(() => {
      if (!document.hidden) void latest.current()
    }, 4000)
    const expiry = setTimeout(() => {
      expire(true)
      clearInterval(timer)
    }, 900000)
    return () => {
      clearInterval(timer)
      clearTimeout(expiry)
    }
  }, [code])
  useEffect(() => {
    if (code && work.machines.some((m) => m.remote === "own-" + code.slice(0, 32))) open(name)
  }, [code, work.machines])
  async function issue() {
    try {
      const r = await fetch("/api/connect", {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      if (r.status === 503) return "Server connections are unavailable. Contact the Innkeep administrator."
      if (r.status === 409) return "That name is in use, or a server is still connecting with it. Try another name."
      if (!r.ok) throw Error()
      const result = await r.json()
      if (!/^[a-f0-9]{96}$/.test(result.code)) throw Error()
      setCode(result.code)
      return ""
    } catch {
      return "Couldn’t create a command. Check your connection and try again."
    }
  }
  const line = "curl -fsSL https://innkeep.tech/connect.sh | sudo sh -s -- " + code
  return (
    <Dialog title={code ? "Paste one command" : "Add machine"} close={close}>
      {code ? (
        <form className="enroll" onSubmit={(e) => e.preventDefault()}>
          <p>
            Run this in a terminal on <strong>{name}</strong>. Keep the command private. It works once and
            expires in 15 minutes.
          </p>
          {!expired && (
            <code ref={command} tabIndex={0}>
              {line}
            </code>
          )}
          <p className="hint" role="status">
            {expired
              ? "This command expired. Close this dialog and create another."
              : "Checking for your server. You can close this window after running the command."}
          </p>
          <Problem>{error}</Problem>
          <div className="actions">
            <button type="button" onClick={close}>
              Close
            </button>
            {!expired && (
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(line)
                    copy(true)
                  } catch {
                    command.current?.focus()
                    setError("Select the command above and copy it manually.")
                  }
                }}
              >
                {copied ? "Copied" : "Copy command"}
              </button>
            )}
          </div>
        </form>
      ) : (
        <form
          className="enroll"
          noValidate
          onSubmit={(e) => {
            if (provider === "boxd") {
              e.preventDefault()
              boxd()
            } else submit(e, issue)
          }}
        >
          <div className="field">
            Provider
            <Select
              label="Provider"
              value={provider}
              change={choose}
              options={[
                { value: "boxd", label: "Boxd", hint: "Create a private machine" },
                { value: "own", label: "Your own server", hint: "Paste one command" },
              ]}
            />
          </div>
          {provider === "own" ? (
            <>
              <NameField label="Name" value={name} change={change} taken={taken} checked={checked} />
              <div>
                <strong>Paste one command</strong>
                <p className="hint">
                  Use an x86-64 server with systemd and Ubuntu 22.04+ or Debian 12+. Innkeep installs Docker
                  if needed.
                </p>
                <p className="hint">Docker access gives Innkeep root access to this server.</p>
              </div>
              <Problem>{error}</Problem>
            </>
          ) : (
            <p>
              {work.connected
                ? "Choose a size and region for a new machine in your Boxd account."
                : "Link your Boxd account to create a private machine."}
            </p>
          )}
          <div className="actions">
            <button type="button" onClick={close}>
              Cancel
            </button>
            <Submit pending={pending} waiting="Creating command">
              {provider === "own" ? "Get command" : work.connected ? "Continue" : "Connect Boxd"}
            </Submit>
          </div>
        </form>
      )}
    </Dialog>
  )
}
