const local = `port=$(docker compose port mealie 9000) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const verify = `echo "$password" | docker compose exec -T mealie python -c '
import sys, json, urllib.request as http, urllib.error, urllib.parse
base = "http://127.0.0.1:9000/api/"
def login(p):
    body = urllib.parse.urlencode(dict(username="changeme@example.com",password=p)).encode()
    try:
        return json.load(http.urlopen(base+"auth/token", body, timeout=4))["access_token"]
    except urllib.error.HTTPError as e:
        if e.code != 401: raise
        return None
p = sys.stdin.readline().strip()
old = login("MyPassword")
if old and sys.argv[1] == "initialize":
    req = http.Request(base+"users/password", method="PUT", headers={"Content-Type":"application/json", "Authorization":"Bearer "+old}, data=json.dumps(dict(currentPassword="MyPassword",newPassword=p)).encode())
    http.urlopen(req, timeout=4).close()
    if login("MyPassword"): sys.exit(1)
elif old: sys.exit(1)
token = login(p)
if not token: sys.exit(1)
req = http.Request(base+"users/self", headers={"Authorization":"Bearer "+token})
if json.load(http.urlopen(req, timeout=4)).get("admin") is not True: sys.exit(1)
' `

export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 60); do
    if (
      ${local} &&
      ${verify} initialize
    ) >/dev/null 2>&1; then touch confirmed; break; fi
    sleep 2
  done
  test -f confirmed
fi`

export const probe = `test -f confirmed && (
  ${local} &&
  ${verify} check
) >/dev/null 2>&1`
