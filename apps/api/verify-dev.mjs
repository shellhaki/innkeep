async function verify() {
  const origin = "https://innkeep.tech"
  const home = await fetch(origin)
  const html = await home.text()
  if (!home.ok || !html.includes('href="/machines"') || html.includes('data-live="true"')) throw new Error()
  const page = await fetch(origin + "/machines")
  if (!page.ok || !(await page.text()).includes('data-live="true"')) throw new Error()
  const response = await fetch(origin + "/api/workspace")
  if (response.status !== 401) throw new Error()
  console.log("Dashboard reachable, anonymous workspace refused", origin + "/machines")
}
verify().catch(() => {
  console.error("Development verification failed. Check Worker bindings and custom domain propagation.")
  process.exitCode = 1
})
