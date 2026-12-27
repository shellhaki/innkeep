import { wipe } from "../../packages/drivers/src/wipe"

// Coolify's default proxy settings from 4.7.13, minus the published dashboard port and plus trusted headers.
// Only the relay and apps on this machine reach it. The relay reports https, which Innkeep already ended.
const proxy = `name: coolify-proxy
networks:
  coolify:
    external: true
services:
  traefik:
    container_name: coolify-proxy
    image: 'traefik:v3.8'
    restart: unless-stopped
    extra_hosts:
      - 'host.docker.internal:host-gateway'
    networks:
      - coolify
    ports:
      - '127.0.0.1:80:80'
      - '127.0.0.1:443:443'
    healthcheck:
      test: 'wget -qO- http://localhost:80/ping || exit 1'
      interval: 4s
      timeout: 2s
      retries: 5
    volumes:
      - '/var/run/docker.sock:/var/run/docker.sock:ro'
      - '/data/coolify/proxy/:/traefik'
    command:
      - '--ping=true'
      - '--ping.entrypoint=http'
      - '--api.dashboard=true'
      - '--entrypoints.http.address=:80'
      - '--entrypoints.https.address=:443'
      - '--entrypoints.http.http.encodequerysemicolons=true'
      - '--entryPoints.http.http2.maxConcurrentStreams=250'
      - '--entrypoints.https.http.encodequerysemicolons=true'
      - '--entryPoints.https.http2.maxConcurrentStreams=250'
      - '--entrypoints.http.forwardedHeaders.insecure=true'
      - '--providers.file.directory=/traefik/dynamic/'
      - '--providers.file.watch=true'
      - '--certificatesresolvers.letsencrypt.acme.httpchallenge=true'
      - '--certificatesresolvers.letsencrypt.acme.httpchallenge.entrypoint=http'
      - '--certificatesresolvers.letsencrypt.acme.storage=/traefik/acme.json'
      - '--api.insecure=false'
      - '--providers.docker=true'
      - '--providers.docker.exposedbydefault=false'
    labels:
      - traefik.enable=false
      - coolify.managed=true
      - coolify.proxy=true
`

// Coolify controls its machine over SSH as root. This server accepts Coolify's key only, on Docker's own address.
const sshd = `Port 22
ListenAddress ADDRESS
HostKey /etc/innkeep-ssh/host
PidFile /run/innkeep-ssh.pid
AllowUsers root
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
AuthorizedKeysFile /etc/innkeep-ssh/keys
MaxStartups 100
MaxSessions 100
Subsystem sftp internal-sftp
`
// Boxd starts Docker after multi-user.target, so a unit wanted by that target could not wait for Docker.
const unit = `[Unit]
Description=SSH for Coolify on this machine only
After=docker.service
Requires=docker.service

[Service]
RuntimeDirectory=sshd
RuntimeDirectoryPreserve=yes
ExecStart=/usr/sbin/sshd -D -f /etc/innkeep-ssh/config
Restart=always
RestartSec=2

[Install]
WantedBy=docker.service
`
// Coolify's own update script replaces its containers and would lose this installation's settings.
const refuse = `#!/bin/bash
echo "Innkeep manages this version of Coolify. Nothing was changed."
exit 1
`
const encoded = (text: string) => Buffer.from(text).toString("base64")
const write = (text: string, path: string) => `echo ${encoded(text)} | base64 -d | sudo -n tee ${path} >/dev/null`

// Runs before every start, so each part must be safe to repeat.
export const prepare = `if ! docker network inspect coolify >/dev/null 2>&1; then docker network create --attachable coolify >/dev/null; fi
if ! sudo -n test -f /data/coolify/proxy/docker-compose.yml; then
  sudo -n mkdir -p /data/coolify/source /data/coolify/ssh/keys /data/coolify/ssh/mux /data/coolify/images/avatars /data/coolify/images/project-icons \\
    /data/coolify/applications /data/coolify/databases /data/coolify/services /data/coolify/backups /data/coolify/proxy/dynamic /data/coolify/sentinel
  sudo -n chown -R 9999:root /data/coolify
  sudo -n chmod -R 700 /data/coolify
  ${write(proxy, "/data/coolify/proxy/docker-compose.yml")}
fi
${write(refuse, "/data/coolify/source/innkeep-upgrade.sh")}
key=/data/coolify/ssh/keys/id.root@host.docker.internal
sudo -n mkdir -p /etc/innkeep-ssh
if ! sudo -n test -f /etc/innkeep-ssh/keys; then
  sudo -n rm -f $key $key.pub /etc/innkeep-ssh/host
  sudo -n ssh-keygen -q -t ed25519 -N "" -C innkeep -f /etc/innkeep-ssh/host
  sudo -n ssh-keygen -q -t ed25519 -N "" -C coolify -f $key
  sudo -n chown 9999 $key
  sudo -n cp $key.pub /etc/innkeep-ssh/keys
fi
address=$(docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}')
test -n "$address"
echo ${encoded(sshd)} | base64 -d | sed "s/ADDRESS/$address/" | sudo -n tee /etc/innkeep-ssh/config >/dev/null
${write(unit, "/etc/systemd/system/innkeep-ssh.service")}
sudo -n systemctl daemon-reload
sudo -n systemctl enable --now innkeep-ssh.service 2>/dev/null
sudo -n systemctl is-active --quiet innkeep-ssh.service`

const query = "docker compose exec -T db psql -v ON_ERROR_STOP=1 -U coolify -qtA"
const owner = `${query} -c "SELECT count(*) FROM users u, instance_settings i WHERE u.id=0 AND i.id=0 AND NOT i.is_registration_enabled"`

// Coolify creates the owner from its environment and then never opens public sign-up.
export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 90); do
    if test "$(${owner} 2>/dev/null)" = 1; then break; fi
    sleep 2
  done
  test "$(${owner})" = 1
  ${query} -c "UPDATE instance_settings SET is_auto_update_enabled=false, do_not_track=true, fqdn='$(sed -n 's/^ORIGIN=//p' .env)' WHERE id=0"
  docker compose exec -T coolify php artisan cache:clear >/dev/null
  touch confirmed
fi`

// The owner exists, sign-up is off, and the sign-up page itself refuses.
export const probe = `test -f confirmed && test "$(${owner})" = 1 && port=$(docker compose port relay 8080) &&
page=$(curl -sS -o /dev/null -w "%{http_code} %{redirect_url}" --max-time 20 "http://127.0.0.1:\${port##*:}/register") &&
case "$page" in 302*/login|403*|404*) true;; *) false;; esac`

export const dispose = `sudo -n systemctl disable --now innkeep-ssh.service 2>/dev/null || true
sudo -n rm -rf /etc/systemd/system/innkeep-ssh.service /etc/innkeep-ssh
sudo -n systemctl daemon-reload
${wipe}
sudo -n rm -rf /data/coolify`
