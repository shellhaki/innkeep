export const probe = `docker compose exec -T -u git gitea gitea admin user list --admin 2>/dev/null | grep -Eq '^[0-9]+[[:space:]]+[^ ]+[[:space:]]+[^ ]+[[:space:]]+true[[:space:]]'`
