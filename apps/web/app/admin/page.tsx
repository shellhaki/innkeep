import Admin from "./admin"
import "../machines/workspace.css"
import "./admin.css"

export const metadata = { title: "Admin · Innkeep", robots: { index: false } }

export default function Page() {
  return (
    <div id="admin">
      <Admin />
    </div>
  )
}
