const local = `port=$(docker compose port freshrss 80) && port=\${port##*:} &&
base=http://127.0.0.1:$port &&
password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) && test -n "$password"`
const verify = `echo "$password" | docker compose exec -T freshrss php -r '
  require "cli/_cli.php";
  $config = FreshRSS_Context::systemConf();
  $user = require "data/users/admin/config.php";
  exit($config->default_user === "admin" && $config->auth_type === "form" && $user["enabled"] && $config->limits["max_registrations"] === 1 &&
    password_verify(trim(fgets(STDIN)), $user["passwordHash"]) ? 0 : 1);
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
