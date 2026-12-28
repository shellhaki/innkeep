import { createHash, timingSafeEqual } from "node:crypto"
import { createServer, request, type IncomingMessage } from "node:http"
import { execFile } from "node:child_process"
import { readFileSync } from "node:fs"
import { rename, writeFile } from "node:fs/promises"
import { availableParallelism, totalmem } from "node:os"
import { promisify } from "node:util"
import { cpuTicks, memory } from "../collector/src/system"

const run = promisify(execFile)
const config = (file: string) => readFileSync("/opt/innkeep/" + file, "utf8").trim()
const hash = Buffer.from(config("hash"), "hex")
const id = config("id")
const token = config("metrics")
if (hash.length !== 32 || !/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{64}$/.test(token))
  throw Error("Invalid configuration")

function authorized(req: IncomingMessage) {
  const key = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? "")?.[1]
  return !!key && timingSafeEqual(hash, createHash("sha256").update(key).digest())
}

// A stopped project can lose its port to an unrelated process. Verify the live binding
// against Docker instead of trusting the last successful health check.
function ownsPort(port: number) {
  const project = "ik" + id + "-ikapp" + (port - 10000)
  const filters = encodeURIComponent(JSON.stringify({ label: ["com.docker.compose.project=" + project] }))
  return new Promise<boolean>((resolve) => {
    const query = request(
      {
        socketPath: "/var/run/docker.sock",
        path: "/v1.48/containers/json?filters=" + filters,
        timeout: 3000,
      },
      (reply) => {
        let body = ""
        reply.setEncoding("utf8")
        reply.on("data", (part) => {
          body += part
          if (body.length > 1048576) reply.destroy()
        })
        reply.on("error", () => resolve(false))
        reply.on("end", () => {
          try {
            const list: unknown = JSON.parse(body)
            resolve(
              reply.statusCode === 200 &&
                Array.isArray(list) &&
                list.some(
                  (container) =>
                    container.Labels?.["com.docker.compose.project"] === project &&
                    Array.isArray(container.Ports) &&
                    container.Ports.some(
                      (entry: { IP: string; PublicPort: number; Type: string }) =>
                        entry.IP === "127.0.0.1" && entry.PublicPort === port && entry.Type === "tcp",
                    ),
                ),
            )
          } catch {
            resolve(false)
          }
        })
        reply.on("close", () => resolve(false))
      },
    )
    query.on("timeout", () => query.destroy())
    query.on("error", () => resolve(false))
    query.end()
  })
}

async function upstream(req: IncomingMessage) {
  const headers = { ...req.headers }
  const port = headers["x-innkeep-port"]
  if (typeof port !== "string" || !/^1\d{4}$/.test(port) || Number(port) <= 10000) return
  if (!(await ownsPort(Number(port)))) return
  const auth = headers["x-innkeep-authorization"]
  delete headers["x-innkeep-control"]
  delete headers.authorization
  delete headers["x-innkeep-authorization"]
  delete headers["x-innkeep-port"]
  delete headers["proxy-authorization"]
  if (typeof auth === "string") headers.authorization = auth
  headers.host = String(headers["x-forwarded-host"] || "localhost")
  try {
    return request({ host: "127.0.0.1", port: Number(port), path: req.url, method: req.method, headers })
  } catch {
    return
  }
}

async function control(req: IncomingMessage) {
  if (req.url === "/facts" && req.method === "GET")
    return { id, vcpu: availableParallelism(), memory: Math.floor(totalmem() / 1048576) }
  if (req.method !== "POST") throw Error()
  if (req.url === "/disconnect") {
    await writeFile("/home/innkeep/disconnect", id)
    setTimeout(() => process.exit(0), 300)
    return { ok: true }
  }
  let body = ""
  req.setEncoding("utf8")
  for await (const chunk of req) {
    body += chunk
    if (body.length > 1048576) throw Error()
  }
  const input: unknown = JSON.parse(body)
  if (!input || typeof input !== "object") throw Error()
  if (
    req.url === "/upload" &&
    "path" in input &&
    typeof input.path === "string" &&
    /^\/home\/innkeep\/innkeep\/ikapp[1-9]\d{0,3}\/(compose\.yaml|origin|alias|owner)$/.test(input.path) &&
    "data" in input &&
    typeof input.data === "string"
  ) {
    const tmp = input.path + "." + crypto.randomUUID()
    await writeFile(tmp, input.data, { mode: 0o600, flag: "wx" })
    await rename(tmp, input.path)
    return { ok: true }
  }
  if (req.url !== "/exec" || !("command" in input)) throw Error()
  const cmd = input.command
  const args = typeof cmd === "string" ? ["/bin/sh", "-c", cmd] : cmd
  if (!Array.isArray(args) || !args.length || !args.every((arg: unknown) => typeof arg === "string"))
    throw Error()
  try {
    const { stdout } = await run("timeout", ["-k", "3", "80", ...args], {
      timeout: 85000,
      maxBuffer: 2097152,
    })
    return { success: true, stdout }
  } catch {
    return { success: false, stdout: "" }
  }
}

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store, no-transform")
  if (!authorized(req)) return void res.writeHead(401).end()
  if ("x-innkeep-port" in req.headers) {
    const proxy = await upstream(req)
    if (!proxy) return void res.writeHead(403).end()
    proxy.on("response", (reply) => {
      res.writeHead(reply.statusCode ?? 502, {
        ...reply.headers,
        "cache-control": "private, no-store, no-transform",
      })
      res.flushHeaders()
      reply.on("error", () => res.destroy()).pipe(res)
      res.on("close", () => reply.destroy())
    })
    proxy.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(502).end()))
    req.on("aborted", () => proxy.destroy()).pipe(proxy)
    return
  }
  if (req.headers["x-innkeep-control"] !== "1") return void res.writeHead(403).end()
  void control(req).then(
    (result) => res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result)),
    () => res.writeHead(400).end(),
  )
})
server.on("upgrade", async (req, socket, head) => {
  socket.on("error", () => socket.destroy())
  const proxy = authorized(req) && req.headers.upgrade?.toLowerCase() === "websocket" && (await upstream(req))
  if (!proxy || socket.destroyed) {
    if (proxy) proxy.destroy()
    return void socket.destroy()
  }
  socket.on("error", () => proxy.destroy())
  proxy.on("error", () => socket.destroy())
  proxy.on("response", (reply) => {
    reply.destroy()
    socket.destroy()
  })
  proxy.on("upgrade", (reply, peer, rest) => {
    peer.on("error", () => socket.destroy())
    socket.on("close", () => peer.destroy())
    peer.on("close", () => socket.destroy())
    socket.write("HTTP/1.1 101 Switching Protocols\r\n")
    for (let i = 0; i < reply.rawHeaders.length; i += 2)
      socket.write(reply.rawHeaders[i] + ": " + reply.rawHeaders[i + 1] + "\r\n")
    socket.write("\r\n")
    socket.write(rest)
    peer.write(head)
    peer.pipe(socket).pipe(peer)
  })
  proxy.end()
})
server.listen(29771, "127.0.0.1")

let previous = cpuTicks(readFileSync("/proc/stat", "utf8"))
setInterval(async () => {
  try {
    const next = cpuTicks(readFileSync("/proc/stat", "utf8"))
    const cpuPercent = 100 * (1 - (next.idle - previous.idle) / (next.total - previous.total))
    previous = next
    const response = await fetch("https://innkeep.tech/metrics/own-" + id + "/samples", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ cpuPercent, ...memory(readFileSync("/proc/meminfo", "utf8")) }),
    })
    await response.body?.cancel()
  } catch {
    console.error("Sample unavailable")
  }
}, 5000)
