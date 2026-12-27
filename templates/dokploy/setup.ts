// Boxd's kernel has no IPVS, so a Swarm service cannot use a virtual address. Dokploy's databases already use
// dnsrr and its apps accept it, so the first start makes dnsrr the default for new apps.
const traefik = `global: { sendAnonymousUsage: false }
providers:
  swarm: { exposedByDefault: false, watch: true }
  docker: { exposedByDefault: false, watch: true, network: dokploy-network }
  file: { directory: /etc/dokploy/traefik/dynamic, watch: true }
entryPoints:
  web:
    address: ":80"
    # Only the relay reaches this port. It reports https, which Innkeep already ended.
    forwardedHeaders: { insecure: true }
  websecure:
    address: ":443"
    http: { tls: {} }
certificatesResolvers:
  letsencrypt:
    acme:
      email: test@localhost.com
      storage: /etc/dokploy/traefik/dynamic/acme.json
      httpChallenge: { entryPoint: web }
`

// Runs before every start. One machine is the whole Swarm, so it listens on loopback only.
export const prepare = `if test "$(docker info --format '{{.Swarm.LocalNodeState}}')" != active; then
  docker swarm init --advertise-addr 127.0.0.1 --listen-addr 127.0.0.1:2377 >/dev/null
fi
if ! docker network inspect dokploy-network >/dev/null 2>&1; then
  docker network create --driver overlay --attachable dokploy-network >/dev/null
fi
sudo -n mkdir -p /etc/dokploy/traefik/dynamic
if ! sudo -n test -s /etc/dokploy/traefik/traefik.yml; then
  printf '%s' '${traefik.replaceAll("'", "")}' | sudo -n tee /etc/dokploy/traefik/traefik.yml >/dev/null
fi
# Changing Traefik's ports in Dokploy replaces the container. Compose needs the name back.
if test -n "$(docker ps -aq --filter name=^dokploy-traefik$)" && test -z "$(docker compose ps -aq traefik)"; then
  docker rm -f dokploy-traefik >/dev/null
fi`

const post = (path: string) => `port=$(docker compose port relay 8080) &&
  curl -sS --max-time 20 -H "Content-Type: application/json" -H "Origin: $(sed -n 's/^ORIGIN=//p' .env)" --data-binary @- "http://127.0.0.1:\${port##*:}/api/auth/${path}"`
const account = `printf '{"name":"Owner","email":"%s","password":"Ik-%s"}' "$(sed -n 's/^ADMIN_EMAIL=//p' .env)" "$(sed -n 's/^ADMIN_PASSWORD=//p' .env)"`
const query = "docker compose exec -T db psql -v ON_ERROR_STOP=1 -U dokploy -qtA"

export const initialize = `if ! test -f confirmed; then
  for attempt in $(seq 1 90); do
    if docker compose exec -T dokploy curl -fsS --max-time 3 http://127.0.0.1:3000/api/health >/dev/null 2>&1; then break; fi
    sleep 2
  done
  ${query} -c "ALTER TABLE application ALTER COLUMN \\"endpointSpecSwarm\\" SET DEFAULT '{\\"Mode\\":\\"dnsrr\\"}'"
  ${account} | (${post("sign-up/email")}) >/dev/null
  ${account} | (${post("sign-in/email")}) | grep -q '"token":'
  ${query} -c "UPDATE \\"webServerSettings\\" SET host='$(sed -n 's/^HOST=//p' .env)', https=true"
  touch confirmed
fi`

// The owner exists in the database, and Dokploy itself refuses one more sign-up.
export const probe = `test -f confirmed &&
test "$(${query} -c "SELECT count(*) > 0 FROM member WHERE role='owner'")" = t &&
printf '{"name":"x","email":"probe@example.org","password":"Aa1-%s"}' "$(openssl rand -hex 32)" |
  (${post("sign-up/email")}) | grep -q "Admin is already created"`

// Nothing else lives on this machine except Innkeep's metrics collector, so everything else came from Dokploy.
export const dispose = `docker service ls -q | xargs -r docker service rm >/dev/null
if test "$(docker info --format '{{.Swarm.LocalNodeState}}')" = active; then docker swarm leave --force >/dev/null; fi
metrics=$(docker ps -aq --filter label=com.docker.compose.project=innkeep-metrics)
for container in $(docker ps -aq); do
  if ! echo "$metrics" | grep -qx "$container"; then docker rm -fv "$container" >/dev/null; fi
done
docker volume prune -af >/dev/null
docker network prune -f >/dev/null
docker image prune -af >/dev/null
docker builder prune -af >/dev/null
sudo -n rm -rf /etc/dokploy`
