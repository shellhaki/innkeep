import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync, unlinkSync } from "node:fs"
import { fileURLToPath } from "node:url"

process.chdir(fileURLToPath(new URL(".", import.meta.url)))
const dry = process.argv[2] === "--dry-run"
if (!dry && process.argv[2] !== "--deploy") throw new Error("Choose --dry-run or --deploy")

const { DATABASE_URL, KEYRING, QUANTUM_KEYRING, SERVICE_SECRET, RESEND_API_KEY, EMAIL_FROM, CF_API_TOKEN, CF_ZONE_ID, ADMIN_USERNAME, ADMIN_PASSWORD, ...env } = process.env
if (!dry && (ADMIN_USERNAME || ADMIN_PASSWORD) && !(ADMIN_USERNAME && ADMIN_PASSWORD?.length >= 16))
  throw new Error("Set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 16 characters, or neither")
const name = "innkeep-api-dev"
const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"))
config.name = name
for (const workflow of config.workflows) workflow.name += "-dev"

function wrangler(args, input) {
  const bin = "../../node_modules/.bin/wrangler"
  // Node hands a child a socket, which Linux cannot reopen as /dev/stdin. cat turns it into a pipe.
  const [file, list] = input ? ["sh", ["-c", 'cat | "$0" "$@"', bin, ...args]] : [bin, args]
  return execFileSync(file, list, {
    env: { ...env, WRANGLER_HIDE_BANNER: "true" },
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    input,
  })
}

async function hyperdrive() {
  const db = new URL(DATABASE_URL)
  if (
    !["postgresql:", "postgres:"].includes(db.protocol) ||
    !db.password ||
    !db.username ||
    db.pathname.length < 2
  ) {
    throw new Error("Invalid database origin")
  }
  const { accounts } = JSON.parse(wrangler(["whoami", "--json"]))
  if (accounts.length !== 1) throw new Error("Expected one Cloudflare account")
  const { token } = JSON.parse(wrangler(["auth", "token", "--json"]))
  const account = "https://api.cloudflare.com/client/v4/accounts/" + accounts[0].id
  const url = account + "/hyperdrive/configs"
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" }
  config.vars = { METRICS_ORIGIN: "https://innkeep.tech", CF_ACCOUNT_ID: accounts[0].id }
  const origin = {
    scheme: "postgresql",
    host: db.hostname,
    port: Number(db.port || 5432),
    database: decodeURIComponent(db.pathname.slice(1)),
    user: decodeURIComponent(db.username),
  }
  const list = await fetch(url, { headers }).then((r) => r.json())
  if (!list.success) throw new Error("Cannot list Hyperdrive configurations")
  const existing = list.result.find((item) => item.name === name)
  if (existing) {
    if (
      !existing.caching.disabled ||
      Object.keys(origin).some((key) => existing.origin[key] !== origin[key])
    ) {
      throw new Error("Existing Hyperdrive configuration differs")
    }
    return existing.id
  }
  const created = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name,
      origin: { ...origin, password: decodeURIComponent(db.password) },
      caching: { disabled: true },
      tls: { sslmode: "verify-full" },
    }),
  }).then((r) => r.json())
  if (!created.success || !created.result.id) throw new Error("Hyperdrive creation failed")
  return created.result.id
}

const path = "generated/wrangler-dev-" + process.pid + ".json"
let stage = 1
try {
  if (!dry) {
    if (
      !RESEND_API_KEY ||
      !EMAIL_FROM ||
      !/^[^@\s]+@[^@\s]+$/.test(EMAIL_FROM) ||
      !KEYRING ||
      !QUANTUM_KEYRING ||
      !SERVICE_SECRET ||
      SERVICE_SECRET.length < 32 ||
      !DATABASE_URL
    )
      throw new Error()
    for (const value of [KEYRING, QUANTUM_KEYRING]) {
      const ring = JSON.parse(value)
      if (Buffer.from(ring.keys[ring.active], "base64").length !== 32) throw new Error()
    }
    stage = 2
    config.hyperdrive[0].id = await hyperdrive()
  }
  stage = 3
  config.main = "../src/worker.ts"
  writeFileSync(path, JSON.stringify(config), { flag: "wx" })
  try {
    const args = ["deploy", "--config", path, "--secrets-file", "/dev/stdin"]
    if (dry) args.push("--dry-run")
    const secrets = dry
      ? { KEYRING: "sample", QUANTUM_KEYRING: "sample", SERVICE_SECRET: "sample" }
      : { KEYRING, QUANTUM_KEYRING, SERVICE_SECRET, RESEND_API_KEY, EMAIL_FROM, CF_API_TOKEN, CF_ZONE_ID, ADMIN_USERNAME, ADMIN_PASSWORD }
    wrangler(args, JSON.stringify(secrets))
  } finally {
    unlinkSync(path)
  }
  if (!dry) {
    stage = 4
    const bindings = JSON.parse(wrangler(["secret", "list", "--name", name, "--format", "json"]))
    for (const key of ["KEYRING", "QUANTUM_KEYRING", "SERVICE_SECRET", "RESEND_API_KEY", "EMAIL_FROM"]) {
      if (!bindings.some((binding) => binding.name === key)) throw new Error()
    }
    console.log("Development dashboard origin", config.vars.METRICS_ORIGIN)
  }
} catch (error) {
  if (dry) console.error(error.stderr || error.message)
  // Wrangler prints binding names, never their values.
  else if (stage === 3) console.error(String(error.stderr ?? "").slice(0, 2000))
  console.error("Development deployment failed at stage", stage)
  process.exitCode = stage
}
