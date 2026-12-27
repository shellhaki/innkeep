const local = `port=$(docker compose port ntfy 80) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const verify = `echo "user = admin:$password" | curl -qfsS --max-time 4 -K - "$base/v1/account" | grep -q '"role":"admin"' `

export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 60); do
    if (
      ${local} &&
      { echo "$password" | docker compose exec -T ntfy sh -ec 'read -r NTFY_PASSWORD; export NTFY_PASSWORD; ntfy user add --role=admin admin' || :; } &&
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
