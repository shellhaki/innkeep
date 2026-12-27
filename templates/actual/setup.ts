export const probe = `docker compose exec -T actual node --input-type=module -e '
const r = await fetch("http://127.0.0.1:5006/account/needs-bootstrap", {
  redirect: "error", signal: AbortSignal.timeout(4000)
})
const body = await r.json()
if (!r.ok || body.status !== "ok" || body.data?.bootstrapped !== true || body.data.loginMethod !== "password") process.exit(1)
' >/dev/null 2>&1`
