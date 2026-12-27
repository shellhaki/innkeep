import Workspace from "./workspace"
import "./workspace.css"

export const metadata = { title: "Machines · Innkeep", robots: { index: false } }

export default function Page() {
  return (
    <div id="workspace">
      <Workspace />
    </div>
  )
}
