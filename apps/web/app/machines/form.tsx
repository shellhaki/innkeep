import { useState, type ReactNode } from "react"

export type Outcome = string | void

/** Tracks one submission. The task returns a message when it fails. */
export function useTask() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function run(task: () => Promise<Outcome> | Outcome) {
    if (pending) return
    setPending(true)
    setError("")
    const problem = await task()
    setError(problem ?? "")
    setPending(false)
  }
  return { pending, error, setError, run }
}

export function Submit({
  pending,
  waiting,
  danger,
  disabled,
  children,
}: {
  pending: boolean
  waiting: string
  danger?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button className={danger ? "destroy" : "primary"} disabled={pending || disabled} aria-busy={pending}>
      {pending && <i className="spinner" />}
      {pending ? waiting : children}
    </button>
  )
}

export function Problem({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="problem">
      {children}
    </p>
  ) : null
}

/** One titled group on a settings or detail page. */
export function Panel({
  title,
  text,
  children,
  danger,
}: {
  title: string
  text?: ReactNode
  children: ReactNode
  danger?: boolean
}) {
  return (
    <section className={danger ? "panel hazard" : "panel"}>
      <header>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </header>
      {children}
    </section>
  )
}

export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="row">
      <div>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <div className="value">{children}</div>
    </div>
  )
}
