const local = `port=$(docker compose port gotify 80) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const verify = `echo "user = admin:$password" | curl -qfsS --max-time 4 -K - -d name=Innkeep "$base/auth/local/login" | grep -q '"admin":true' &&
  test "$(curl -qsS --max-time 4 -o /dev/null -w '%{http_code}' -u admin:admin -d name=Innkeep "$base/auth/local/login")" = 401`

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
