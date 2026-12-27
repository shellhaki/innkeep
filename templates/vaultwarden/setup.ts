// An invitation or a partially created account has no usable password and keys.
export const probe = `docker compose exec -T db psql -U vaultwarden -Atc 'SELECT EXISTS (SELECT 1 FROM users WHERE enabled AND length(password_hash)>0 AND length(akey)>0 AND length(private_key)>0)' 2>/dev/null | grep -qx t`

// Compose loads the override on every subsequent up, including address changes.
// Retrying after a crash must reconcile Docker even if the override already exists.
export const finalize = String.raw`printf '%s\n' 'services:' '  vaultwarden:' '    environment:' '      SIGNUPS_ALLOWED: "false"' > compose.override.next
mv compose.override.next compose.override.yaml
docker compose up -d vaultwarden >/dev/null 2>&1
for attempt in $(seq 1 20); do
  if docker compose exec -T vaultwarden sh -ec '
    test "$SIGNUPS_ALLOWED" = false
    curl -qfsS --max-time 3 http://127.0.0.1/api/config | grep -q "\"disableUserRegistration\":true"
    curl -qsS --max-time 3 -H "Content-Type: application/json" -d "{\"email\":\"closed@example.org\"}" -w "%{http_code}" http://127.0.0.1/identity/accounts/register/send-verification-email |
      grep -q "Registration not allowed or user already exists.*400$"
  ' >/dev/null 2>&1; then break; fi
  test "$attempt" -lt 20 || exit 1
  sleep 1
done`
