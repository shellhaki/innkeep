import { useEffect, useState } from "react"
import { Icon } from "./icons"
import { Panel, Row, Problem, Submit, useTask } from "./form"
import { Dialog } from "./dialogs"
import { live, type useRemote } from "./live"
import { catalog, type Machine, type Service } from "./model"

export type SubmitChange = ReturnType<typeof useRemote>["submit"]

export function OpenApp({ s, label = "Open app" }: { s: Service; label?: string }) {
  const task = useTask()
  if (!s.url) return null
  if (!live || s.published)
    return (
      <a href={s.url} target="_blank" rel="noopener noreferrer" className="button">
        {label}
      </a>
    )
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const address = s.url!
        void task.run(async () => {
          const ticket = crypto.randomUUID()
          const result = await fetch("/api/open", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ticket, machine: s.machine, service: s.name }),
          }).catch(() => null)
          if (!result?.ok) return "Couldn’t open setup. Refresh and try again."
          // CORS fetch sends Origin even with the dashboard’s no-referrer policy.
          const exchange = await fetch(address + "/.innkeep/open", {
            method: "POST",
            credentials: "include",
            redirect: "error",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: "ticket=" + ticket,
          }).catch(() => null)
          if (!exchange?.ok) return "Setup access expired. Refresh and try again."
          location.assign(address)
          return
        })
      }}
    >
      <Submit pending={task.pending} waiting="Opening…">
        {label}
      </Submit>
      <Problem>{task.error}</Problem>
    </form>
  )
}

export function CopyIcon({ value, label }: { value: string; label: string }) {
  const [state, set] = useState<"" | "Copied" | "Copying was blocked">("")
  useEffect(() => {
    if (!state) return
    const timer = setTimeout(() => set(""), 1600)
    return () => clearTimeout(timer)
  }, [state])
  return (
    <button
      type="button"
      className="icon"
      aria-label={state || label}
      title={state || label}
      onClick={() => void navigator.clipboard.writeText(value).then(() => set("Copied"), () => set("Copying was blocked"))}
    >
      <Icon name={state === "Copied" ? "check" : "copy"} size={17} />
    </button>
  )
}

export function Copy({ value }: { value: string }) {
  const [label, set] = useState("Copy")
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set("Copied")
        } catch {
          set("Select and copy manually")
        }
      }}
    >
      {label}
    </button>
  )
}

export function Address({ s, machine, submit }: { s: Service; machine: Machine; submit: SubmitChange }) {
  const task = useTask()
  const [adding, set] = useState(false)
  const [value, change] = useState("")
  const close = () => {
    set(false)
    task.setError("")
    change("")
  }
  const privateUrl = `http://${s.privateName ?? s.name}:${catalog[s.kind].port}`
  const disabled = task.pending || !!machine.job || !s.url
  function send(action: string, domain: string) {
    void task.run(() =>
      submit({ action, domain, machine: s.machine, service: s.name, revision: machine.revision }, close),
    )
  }
  return (
    <Panel title="Domains">
      <div className="addresses">
        {s.free ? (
          <Row
            label={s.free}
            hint={
              s.ownerOnly ? "Private. Only you can open this app." : s.published
                ? "Free Innkeep address"
                : "Only you can open setup. Create the app’s admin account to make this address public."
            }
          >
            <Copy value={s.free} />
          </Row>
        ) : (
          <Row label={live ? "Preparing address…" : "Sandbox"}>No public address</Row>
        )}
        {!s.sites && (
          <Row label="Private address" hint="Other services on this machine can use this address.">
            <code>{privateUrl}</code>
            <Copy value={privateUrl} />
          </Row>
        )}
        {s.sites && s.free && (
          <Row
            label="Your sites"
            hint={
              s.published
                ? `Put any name and two dashes in front of this address, such as blog--${s.free}. Enter it as a domain on your app in ${catalog[s.kind].title}. HTTPS already works.`
                : "Addresses for the apps you deploy start working after setup."
            }
          >
            <Copy value={"--" + s.free} />
          </Row>
        )}
        {s.domains?.map((d) => (
          <div key={d.name}>
            <Row label={d.name} hint={d.status[0]!.toUpperCase() + d.status.slice(1) + (s.url === "https://" + d.name ? " · Primary" : "")}>
              <button disabled={disabled} onClick={() => send("check", d.name)}>
                Check now
              </button>
              <button disabled={disabled} onClick={() => send("unbind", d.name)}>
                Remove
              </button>
            </Row>
            {d.status !== "active" && s.free && (
              <>
                <Row label="CNAME name" hint={d.name}>
                  <Copy value={d.name} />
                </Row>
                <Row label="Target · DNS only" hint={s.free}>
                  <Copy value={s.free} />
                </Row>
              </>
            )}
          </div>
        ))}
        <Row
          label="Custom domains"
          hint={
            s.ownerOnly ? "Private apps cannot use custom domains." : !s.customDomains
              ? "Custom domains aren’t available yet."
              : !s.published
                ? "Finish setup first."
                : !s.domains?.length
                  ? s.sites ? "Use your own domain for an app you deploy." : "No domains added. The first active domain becomes primary."
                  : s.sites ? `Enter each domain on your app in ${catalog[s.kind].title} too.` : "Changing the primary address may restart the app."
          }
        >
          {s.customDomains && s.published && (
            <button disabled={disabled} onClick={() => set(true)}>
              Add domain
            </button>
          )}
        </Row>
        {!adding && <Problem>{task.error}</Problem>}
        {adding && (
          <Dialog title="Add domain" close={close}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send("bind", value.trim().toLowerCase())
              }}
            >
              <label className="field">
                Domain
                <input
                  required
                  maxLength={253}
                  pattern="([a-zA-Z0-9\-]+\.)+[a-zA-Z]{2,63}"
                  placeholder="app.example.com"
                  value={value}
                  onChange={(e) => change(e.target.value)}
                />
              </label>
              <p>
                Use a subdomain that supports a DNS-only CNAME.{" "}
                {s.sites
                  ? `Then enter the same domain on your app in ${catalog[s.kind].title}.`
                  : "Activating the first domain may restart the app."}
              </p>
              <Problem>{task.error}</Problem>
              <div className="actions">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <Submit pending={task.pending} waiting="Adding">
                  Add domain
                </Submit>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    </Panel>
  )
}
