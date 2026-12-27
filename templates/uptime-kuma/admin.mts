import type { Admin } from "../../scripts/templates.mts"
export default async function create({ origin, password }: Admin) {
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(origin.replace("http", "ws") + "/socket.io/?EIO=4&transport=websocket")
    const timer = setTimeout(() => {
      ws.close()
      reject(Error("Setup timeout"))
    }, 10000)
    ws.onmessage = ({ data }) => {
      if (data.startsWith("0")) ws.send("40")
      if (data.startsWith('42["loginRequired"')) ws.send("421" + JSON.stringify(["setup", "owner", password]))
      if (data.startsWith("431")) {
        clearTimeout(timer)
        ws.close()
        JSON.parse(data.slice(3))[0].ok ? resolve() : reject(Error("Setup refused"))
      }
    }
  })
}
