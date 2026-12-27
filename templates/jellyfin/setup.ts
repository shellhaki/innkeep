const local = `port=$(docker compose port jellyfin 8096) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const login = `printf '{"Username":"owner","Pw":"%s"}' "$password" |
  curl -qfsS --max-time 5 -H 'Content-Type: application/json' -H 'Authorization: MediaBrowser Client="Setup", Device="Server", DeviceId="initial", Version="1.0"' --data-binary @- "$base/Users/AuthenticateByName" |
  grep -q '"IsAdministrator":true' `
const verify = `curl -qfsS --max-time 4 "$base/System/Info/Public" | grep -q '"StartupWizardCompleted":true' &&
  ${login}`

export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 60); do
    if (
      ${local} &&
      if curl -qfsS --max-time 4 "$base/Startup/User" >/dev/null; then
        printf '{"Name":"owner","Password":"%s"}' "$password" |
        curl -qfsS --max-time 5 -H 'Content-Type: application/json' --data-binary @- "$base/Startup/User" || { ${login} || exit 1; }
        curl -qfsS --max-time 5 -X POST "$base/Startup/Complete" || exit 1
      fi &&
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
