import { readFile } from "node:fs/promises"
import { setTimeout as sleep } from "node:timers/promises"
import { cpuTicks, memory } from "./system"

const url = new URL((await readFile("/config/endpoint", "utf8")).trim())
const token = (await readFile("/config/token", "utf8")).trim()
if (url.protocol !== "https:" || !/^[0-9a-f]{64}$/.test(token)) throw new Error("Invalid configuration")

let previous = cpuTicks(await readFile("/proc/stat", "utf8"))
while (true) {
  await sleep(5000)
  try {
    const current = cpuTicks(await readFile("/proc/stat", "utf8"))
    const elapsed = current.total - previous.total
    const idle = current.idle - previous.idle
    previous = current
    if (elapsed <= 0 || idle < 0 || idle > elapsed) continue
    const cpuPercent = Math.round(1000 * (1 - idle / elapsed)) / 10
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ cpuPercent, ...memory(await readFile("/proc/meminfo", "utf8")) }),
    })
    if (!response.ok) console.error("Sample rejected", response.status)
  } catch {
    console.error("Sample unavailable")
  }
}
