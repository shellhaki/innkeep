import "./docs.css"
import type { ReactNode } from "react"
import { GitHubLink } from "../github"

// The gateway serves these on docs.innkeep.tech, and export.mjs drops the /docs prefix from the links.
export const pages = [
  ["", "Start here", "Guide"],
  ["apps", "Apps and addresses", "Guide"],
  ["agents", "AI agents", "Guide"],
  ["your-server", "Your own server", "Guide"],
  ["infrastructure", "Infrastructure", "How it works"],
  ["security", "Security", "How it works"],
  ["boxd", "Boxd", "How it works"],
  ["self-hosting", "Run your own copy", "Open source"],
] as const
export type Slug = (typeof pages)[number][0]
export const link = (slug: Slug) => "/docs" + (slug && "/" + slug)

export function describe(slug: Slug, title: string, description: string) {
  const url = "https://docs.innkeep.tech/" + slug
  return {
    title: title + " · Innkeep docs",
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, siteName: "Innkeep docs", title, description, images: ["https://innkeep.tech/innkeep-social.png?v=2"] },
  }
}

function Menu({ current }: { current: Slug }) {
  return (
    <nav className="side" aria-label="Docs">
      {pages.map(([slug, title, group], i) => (
        <span key={slug} style={{ display: "contents" }}>
          {pages[i - 1]?.[2] !== group && <p>{group}</p>}
          <a href={link(slug)} aria-current={slug === current ? "page" : undefined}>
            {title}
          </a>
        </span>
      ))}
    </nav>
  )
}

export function Page({ slug, title, lead, children }: { slug: Slug; title: string; lead: ReactNode; children: ReactNode }) {
  const at = pages.findIndex((p) => p[0] === slug)
  const [before, after] = [pages[at - 1], pages[at + 1]]
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="top">
        <a href={link("")}>
          <img src="/innkeep.svg" width="108" height="28" alt="Innkeep docs" />
        </a>
        <span className="tag" aria-hidden="true">Docs</span>
        <a className="site" href="https://innkeep.tech/">
          innkeep.tech
        </a>
        <GitHubLink className="icon" />
        <a className="open" href="https://innkeep.tech/machines">
          Dashboard
        </a>
      </header>
      <div className="shell">
        <Menu current={slug} />
        <main id="content">
          <details className="menu">
            <summary>{pages[at]![1]}</summary>
            <Menu current={slug} />
          </details>
          <article>
            <h1>{title}</h1>
            <p className="lead">{lead}</p>
            {children}
            <footer className="next">
              {before ? <a href={link(before[0])}>← {before[1]}</a> : <span />}
              {after && <a href={link(after[0])}>{after[1]} →</a>}
            </footer>
          </article>
        </main>
      </div>
    </>
  )
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label={head.join(", ")}>
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Flow({ steps }: { steps: [string, string][] }) {
  return (
    <ol className="flow">
      {steps.map(([name, text]) => (
        <li key={name}>
          <strong>{name}</strong>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  )
}
