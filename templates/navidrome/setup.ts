export const probe = `docker compose exec -T navidrome sqlite3 -readonly /data/navidrome.db 'SELECT EXISTS(SELECT 1 FROM user WHERE is_admin = 1 AND length(password) > 0);' 2>/dev/null | grep -qx 1`
