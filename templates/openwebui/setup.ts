const local = `port=$(docker compose port openwebui 8080) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const verify = `echo "$password" | docker compose exec -T openwebui python -c '
import json, os, sys, urllib.request as http
base = "http://127.0.0.1:8080/api/"
payload = dict(email=os.environ["WEBUI_ADMIN_EMAIL"], password=sys.stdin.readline().strip())
request = http.Request(base+"v1/auths/signin", data=json.dumps(payload).encode(), headers={"Content-Type":"application/json"})
if json.load(http.urlopen(request, timeout=6)).get("role") != "admin": sys.exit(1)
config = json.load(http.urlopen(base+"config", timeout=4))
if config["features"]["enable_signup"] is not False or config.get("onboarding"): sys.exit(1)
' `

export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 60); do
    if (
      ${local} &&
      ${verify}
    ) >/dev/null 2>&1; then touch confirmed; break; fi
    sleep 2
  done
  test -f confirmed
fi`

export const probe = `test -f confirmed && (
  ${local} &&
  ${verify}
) >/dev/null 2>&1`
