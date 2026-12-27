// Envi 1.20.0 starts only once its tables and a users file with one administrator exist.
const commit = "0d55abbf6ffd0d19544b962291d076a4eb8c5d81"
const digest = "6ffb3ecc257919efe8247f894063c097495d2a0529fc7d36073b3f6c699b255a"

const signIn = `email=$(sed -n 's/^ADMIN_EMAIL=//p' .env) && password=$(sed -n 's/^ADMIN_PASSWORD=//p' .env) &&
  test -n "$email" && test -n "$password" &&
  port=$(docker compose port relay 8080) &&
  printf '{"email":"%s","password":"%s"}' "$email" "$password" | curl -fsS --max-time 8 -o /dev/null -H "Content-Type: application/json" --data-binary @- "http://127.0.0.1:\${port##*:}/_api/auth/password"`

// The tables load in one transaction, so a retry finds either all of them or none.
export const initialize = `if ! test -f confirmed; then
  if test "$(docker compose exec -T db psql -U envi -tAc "select to_regclass('public.users') is not null")" != t; then
    curl -fsSL --retry 3 --max-time 60 -o schema.sql https://raw.githubusercontent.com/envilabs/envisecrets/${commit}/migrations/schema.sql
    echo "${digest}  schema.sql" | sha256sum -c - >/dev/null
    docker compose exec -T db psql -q -1 -v ON_ERROR_STOP=1 -U envi < schema.sql >/dev/null
    rm schema.sql
  fi
  printf '[[user]]\\nemail = "%s"\\nrole = "admin"\\npassword = "%s"\\n' \\
    "$(sed -n 's/^ADMIN_EMAIL=//p' .env)" "$(sed -n 's/^ADMIN_PASSWORD=//p' .env)" |
    docker compose run --rm --no-deps -T --entrypoint sh api -c 'umask 077; test -s /data/users.toml || cat > /data/users.toml'
  docker compose restart api
  for attempt in $(seq 1 60); do
    if (
      ${signIn}
    ) >/dev/null 2>&1; then touch confirmed; break; fi
    sleep 2
  done
  test -f confirmed
fi`

// The account exists before the page is ever public, so a changed password later must not close the app.
export const probe = `test -f confirmed && port=$(docker compose port relay 8080) &&
curl -fsS --max-time 8 "http://127.0.0.1:\${port##*:}/_api/instance" | grep -q '"sign_in":"password"'`
