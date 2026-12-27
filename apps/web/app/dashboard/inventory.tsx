import { useState } from "react"
import { Icon } from "./icons"
import { AppIcon, Status } from "./service"
import { catalog, type Service } from "./model"
import { Metrics } from "./metrics"

export function Inventory({
  matches,
  filtered,
  clear,
}: {
  matches: Service[]
  filtered: boolean
  clear: () => void
}) {
  const [sort, setSort] = useState<{ key: "name" | "phase"; ascending: boolean }>()
  function column(key: "name" | "phase", label: string) {
    const current = sort?.key === key
    return (
      <th scope="col" aria-sort={!current ? "none" : sort.ascending ? "ascending" : "descending"}>
        <button className="sort" onClick={() => setSort({ key, ascending: !current || !sort.ascending })}>
          {label}
          <Icon name={current ? (sort.ascending ? "up" : "down") : "sort"} size={13} />
        </button>
      </th>
    )
  }
  const rows = sort
    ? [...matches].sort((a, b) => a[sort.key].localeCompare(b[sort.key]) * (sort.ascending ? 1 : -1))
    : matches
  return (
    <div className="inventory">
      {matches.length ? (
        <table>
          <thead>
            <tr>
              {column("name", "Service")}
              {column("phase", "Status")}
              <th scope="col">{"Version"}</th>
              <th scope="col">{"CPU · 5 min"}</th>
              <th aria-label="View" scope="col" />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.name}>
                <td>
                  <a className="rowlink" href={"#Services/" + s.name}>
                    <AppIcon kind={s.kind} />
                    <span>
                      {s.name}
                      <small>
                        {catalog[s.kind].title} · {s.machine}
                      </small>
                    </span>
                  </a>
                </td>
                <td>
                  <Status value={s.phase} />
                </td>
                <td className="mono">{s.version}</td>
                <td>
                  <Metrics services={[s]} compact />
                </td>
                <td>
                  <Icon name="right" size={16} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="blank">
          <h3>{filtered ? "No matches" : "No services yet"}</h3>
          {filtered ? (
            <button onClick={clear}>Clear filter</button>
          ) : (
            <a href="#Machines">Open a machine to add services →</a>
          )}
        </div>
      )}
    </div>
  )
}
