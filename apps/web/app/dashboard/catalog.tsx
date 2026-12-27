import { useState } from "react"
import { Icon } from "./icons"
import { catalog, kinds, policy, type Kind } from "./model"
import { AppIcon } from "./service"

function Example({ kind }: { kind: Kind }) {
  if (kind === "n8n")
    return (
      <div className="flow">
        <span>
          <Icon name="zap" size={24} />
          Trigger
        </span>
        <i />
        <span>
          <Icon name="memory" size={24} />
          Save data
        </span>
        <i />
        <span>
          <Icon name="check" size={24} />
          Notify
        </span>
      </div>
    )
  if (kind === "uptime-kuma")
    return (
      <div className="monitor">
        <span>
          <Icon name="Activity" /> Status check <strong>Online</strong>
        </span>
        <div>
          {Array.from({ length: 40 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <small>Last 40 checks</small>
      </div>
    )
  return (
    <div className="note">
      <span>
        <Icon name="book" /> My notes
      </span>
      <strong>Release checklist</strong>
      <p>
        <Icon name="success" size={15} /> Test the upgrade
      </p>
      <p>
        <Icon name="clock" size={15} /> Review the results
      </p>
    </div>
  )
}

export function Catalog({ choose }: { choose: (kind: Kind) => void }) {
  const [selected, setSelected] = useState<Kind>("n8n")
  const app = catalog[selected]
  return (
    <div className="catalog">
      <div role="group" aria-label="Preview a template" className="choices">
        {kinds.map((kind) => (
          <button key={kind} aria-pressed={selected === kind} onClick={() => setSelected(kind)}>
            <AppIcon kind={kind} />
            <span>
              {catalog[kind].title}
              <small>{["Automation", "Monitoring", "Notes"][kinds.indexOf(kind)]}</small>
            </span>
            <Icon name="right" />
          </button>
        ))}
      </div>
      <div className="preview" aria-live="polite">
        <div className="example" key={selected} aria-label="Illustrative example">
          <Example kind={selected} />
        </div>
        <div className="caption-row">
          <h2>
            {app.title} <small>v{app.version}</small>
          </h2>
          <p>{app.use}</p>
          <div className="properties">
            <span>
              <Icon name="lock" size={16} />
              Private
            </span>
            <span>
              <Icon name={selected === "memos" ? "moon" : "clock"} size={16} />
              {policy(selected)}
            </span>
          </div>
          <button className="primary" onClick={() => choose(selected)}>
            <Icon name="plus" />
            Create {app.title}
          </button>
        </div>
      </div>
    </div>
  )
}
