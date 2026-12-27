import { useState } from "react"
import { Icon } from "./icons"
import { catalog, type Service } from "./model"

function Circuit() {
  return (
    <svg className="circuit" aria-hidden="true" viewBox="0 0 720 288" fill="none">
      <defs>
        <pattern id="grid" width="80" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 20 40 0 80 20 40 40Z" stroke="#fff" strokeOpacity=".08" strokeWidth=".8" />
          <circle cx="40" cy="1" r="1.3" fill="#ffffff42" />
        </pattern>
        <path
          id="wires"
          d="M-20 62 168 156 358 251 554 153 754 53 M-36 266 164 166 352 72 544 168 754 273 M-24 110 130 187 130 215 332 316 M394 324 590 226 590 194 760 109 M-8 190 60 156 156 204 200 182 M530 172 582 198 683 147 744 177 M184 166 184 100 360 12 536 100 536 166"
        />
      </defs>
      <path fill="url(#grid)" d="M0 0H720V288H0z" />
      <use href="#wires" stroke="#eb8947" strokeOpacity=".18" strokeWidth="8" />
      <use href="#wires" stroke="#ff9957" strokeWidth="1.2" strokeOpacity=".85" />
      <use href="#wires" className="pulse" stroke="#fff0c4" strokeWidth="2" strokeDasharray="14 232" />
    </svg>
  )
}

export function Fleet({
  services,
  connected,
  machines = false,
}: {
  services: Service[]
  connected: boolean
  machines?: boolean
}) {
  const [offset, setOffset] = useState(0)
  const start = offset < services.length ? offset : 0
  const shown = services.slice(start, start + 3)
  const sleeping = services.filter((s) => s.phase === "Sleeping").length
  const running = services.filter(
    (s) => !["Starting", "Applying", "Sleeping", "Failed"].includes(s.phase),
  ).length
  const pending = services.length - sleeping - running
  const update = services.find((s) => catalog[s.kind].version !== s.version)
  return (
    <section className="fleet totals" aria-label="Machine overview">
      <div className="readout">
        <div className="caption">
          <img width="16" height="16" alt="" src="/boxd.svg" /> Boxd{" "}
          {connected ? "infrastructure" : "disconnected"}
        </div>
        <a className="machine-count" href={machines ? "#Services" : "#Machines"}>
          {services.length} {services.length === 1 ? "machine" : "machines"} <Icon name="arrow" size={22} />
        </a>
        <div className="counts">
          <span>
            <i />
            {running} running
          </span>
          <span>
            <Icon name="moon" size={15} />
            {sleeping} sleeping
          </span>
          {pending > 0 && <span>{pending} other</span>}
        </div>
        {update ? (
          <a href={"#Services/" + update.name} className="release">
            <Icon name="upgrade" size={16} />
            {update.phase === "Awaiting approval"
              ? "Review rehearsal"
              : update.phase === "Applying" || update.phase === "Rehearsing"
                ? update.phase
                : "Upgrade available"}
            <span>· {catalog[update.kind].title}</span>
            <Icon name="right" size={14} />
          </a>
        ) : (
          <a className="release" href="#Templates">
            <Icon name="Templates" size={16} />
            Browse templates
            <Icon name="right" size={14} />
          </a>
        )}
      </div>
      <div className="map" data-units={shown.length}>
        <Circuit />
        {shown.map((s, index) => (
          <a
            key={s.name}
            className={"node node-" + index}
            href={(machines ? "#Machines/" : "#Services/") + s.name}
            data-state={s.phase}
            aria-label={s.name + ", " + s.phase}
          >
            <div className="server">
              <img className="unit" src="/unit.webp" alt="" width="640" height="640" />
              <img className="plate" src={"/" + catalog[s.kind].icon} alt="" width="56" height="56" />
            </div>
            <span>{s.name}</span>
          </a>
        ))}
      </div>
      {services.length > 3 && (
        <div className="paginate">
          <button
            aria-label="Previous machines"
            onClick={() => setOffset(start ? start - 3 : Math.floor((services.length - 1) / 3) * 3)}
          >
            <Icon name="left" />
          </button>
          <small>
            {start + 1}–{start + shown.length} / {services.length}
          </small>
          <button
            aria-label="Next machines"
            onClick={() => setOffset(start + 3 < services.length ? start + 3 : 0)}
          >
            <Icon name="right" />
          </button>
        </div>
      )}
    </section>
  )
}
