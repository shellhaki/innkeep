import { execFileSync } from "node:child_process"

function inspect(...args) {
  return JSON.parse(
    execFileSync("./node_modules/.bin/wrangler", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  )
}

async function verify() {
  const { accounts } = inspect("whoami", "--json")
  if (accounts.length !== 1) throw new Error()
  const { token } = inspect("auth", "token", "--json")
  const account = "https://api.cloudflare.com/client/v4/accounts/" + accounts[0].id
  const { result } = await fetch(account + "/workers/subdomain", {
    headers: { Authorization: "Bearer " + token },
  }).then((r) => r.json())
  if (!/^[a-z0-9-]+$/.test(result.subdomain)) throw new Error()
  const origin = "https://innkeep-dashboard-dev." + result.subdomain + ".workers.dev"
  const page = await fetch(origin + "/machines")
  if (!page.ok || !(await page.text()).includes('data-live="true"')) throw new Error()
  const response = await fetch(origin + "/api/workspace")
  if (response.status !== 401) throw new Error()
  console.log("Dashboard reachable, anonymous workspace refused", origin + "/machines")
}
verify().catch(() => {
  console.error("Development verification failed. Check Worker bindings and workers.dev propagation.")
  process.exitCode = 1
})
