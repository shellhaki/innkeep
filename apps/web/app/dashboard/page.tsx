import Dashboard from "./dashboard"
import "./dashboard.css"

export const metadata = { title: "Dashboard · Innkeep", robots: { index: false } }

export default function Page() {
  return (
    <div id="workspace">
      <Dashboard />
    </div>
  )
}
