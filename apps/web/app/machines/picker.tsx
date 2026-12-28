import { useMemo, useRef, useState, type ReactNode } from "react"
import { Icon } from "./icons"

export type Choice = {
  id: string
  title: string
  icon: string
  words: string
  group?: string
  proven?: boolean
  taken?: boolean
}

const proven = "Tested"

/** A shelf of keys on the left and the chosen one on display at the right. */
export function Picker({
  noun,
  choices,
  value,
  choose,
  children,
}: {
  noun: string
  choices: Choice[]
  value: string | undefined
  choose: (id: string) => void
  children: ReactNode
}) {
  const [query, search] = useState("")
  const [filter, setFilter] = useState("")
  const shelf = useRef<HTMLDivElement>(null)
  const groups = useMemo(() => [...new Set(choices.flatMap((c) => c.group ?? []))], [choices])
  const text = query.trim().toLowerCase()
  const shown = choices.filter(
    (c) =>
      (!filter || (filter === proven ? c.proven : c.group === filter)) &&
      (c.title + " " + c.words).toLowerCase().includes(text),
  )
  const sections = groups.length && !filter && !text ? groups : [undefined]
  function show(next: string) {
    setFilter(next)
    shelf.current!.scrollTop = 0
  }
  return (
    <div className="picker">
      <div className="shelf">
        <div className="find">
          <Icon name="search" />
          <input
            type="search"
            aria-label={`Search ${noun}`}
            placeholder={`Search ${choices.length} ${noun}`}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              shelf.current!.scrollTop = 0
            }}
            onKeyDown={(e) => {
              // Enter picks the first match. Installing always takes its own button.
              if (e.key !== "Enter") return
              e.preventDefault()
              const first = shown.find((c) => !c.taken)
              if (first) choose(first.id)
            }}
          />
        </div>
        {groups.length > 0 && (
          <div
            className="chips"
            role="group"
            aria-label="Filter"
            onWheel={(e) => {
              if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY
            }}
          >
            {["", proven, ...groups].map((g) => (
              <button type="button" key={g} aria-pressed={filter === g} onClick={(e) => {
                  show(g)
                  // Centering it brings the next filters into view.
                  e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" })
                }}>
                {g || "All"}
              </button>
            ))}
          </div>
        )}
        <div className="tiles" ref={shelf}>
          {!shown.length && <p role="status">Nothing matches. Try another word or filter.</p>}
          {sections.map((g) => (
            <fieldset key={g ?? "all"}>
              <legend className={g ? undefined : "sr-only"}>{g ?? noun}</legend>
              {shown
                .filter((c) => !g || c.group === g)
                .map((c) => (
                  <label className="key" key={c.id}>
                    <input
                      type="radio"
                      name="choice"
                      disabled={!!c.taken}
                      checked={value === c.id}
                      onChange={() => choose(c.id)}
                    />
                    <span className="app-icon">
                      <img loading="lazy" width={34} height={34} alt="" src={"/" + c.icon} />
                    </span>
                    <span>{c.title}</span>
                    {c.taken ? (
                      <small>Installed</small>
                    ) : (
                      c.proven && (
                        <em title="Tested on Innkeep">
                          <Icon name="check" size={11} />
                          <span className="sr-only">Tested</span>
                        </em>
                      )
                    )}
                  </label>
                ))}
            </fieldset>
          ))}
        </div>
      </div>
      <div className="stage">{children}</div>
    </div>
  )
}

/** The display above the details. Its key restarts the entrance when the choice changes. */
export function Showcase({ icon, title, by, children }: { icon: string; title: string; by: string; children: ReactNode }) {
  return (
    <div className="showcase" key={title}>
      <div className="screen">
        <span className="app-icon">
          <img width={52} height={52} alt="" src={"/" + icon} />
        </span>
      </div>
      <h3>{title}</h3>
      <small>{by}</small>
      <p>{children}</p>
    </div>
  )
}

export function Facts({ list }: { list: [string, string][] }) {
  return (
    <dl className="facts">
      {list.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
