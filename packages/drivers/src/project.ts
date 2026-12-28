import { catalog, type ServiceKind } from "./catalog"

// Only the web container gets a shared endpoint. Compose would also register the
// kind as an alias, which is ambiguous when two projects run the same image.
export const ensureNetwork =
  "docker network inspect innkeep >/dev/null 2>&1 || docker network create innkeep >/dev/null"
export function sharedNetwork(namespace?: string) {
  if (!namespace) return ensureNetwork
  return `test "$(docker network inspect ${namespace} --format '{{index .Labels "tech.innkeep.owner"}}')" = "${namespace.slice(2)}"`
}
export function join(kind: ServiceKind, network = "innkeep") {
  return `if test -s alias; then
  web=$(docker compose ps -q ${kind})
  test -n "$web"
  if ! docker inspect -f '{{if index .NetworkSettings.Networks "${network}"}}joined{{end}}' "$web" | grep -qx joined; then
    docker network connect --alias "$(cat alias)" ${network} "$web"
  fi
fi`
}

export function environmentScript(kind: ServiceKind, install = false) {
  const { admin } = catalog[kind]
  return `umask 077
${install ? "" : "test -f .env"}
cp origin .env.next
sed -n -e 's#^ORIGIN=https://#HOST=#p' -e 's#^ORIGIN=http://#HOST=#p' origin >> .env.next
${catalog[kind].secrets
  .map(
    (key) => `if test -f .env; then
  grep -Ex '${key}=[0-9a-f]{64}' .env >> .env.next || exit 1
else
  test ! -f initialized || exit 1
  value=$(openssl rand -hex 32) || exit 1
  echo "${key}=$value" >> .env.next
fi`,
  )
  .join("\n")}
${catalog[kind].derived
  .map((key) => {
    const short = `sed -n 's/^${key.replace(/_(32|B64)$/, "")}=//p' .env.next | cut -c1-32 | tr -d '\\n'`
    return `value=$(${short}${key.endsWith("_B64") ? " | base64" : ""}) && test -n "$value"
echo "${key}=$value" >> .env.next`
  })
  .join("\n")}
${admin?.email ? `value=$(cat owner 2>/dev/null || true)
echo "ADMIN_EMAIL=\${value:-${admin.username}}" >> .env.next` : ""}
chmod 600 .env.next
mv .env.next .env
${install ? "touch initialized" : ""}`
}

export function up(kind: ServiceKind, namespace?: string) {
  return `set -e
${environmentScript(kind, true)}
${sharedNetwork(namespace)}
${catalog[kind].prepare}
docker compose up -d
${catalog[kind].initialize}
${join(kind, namespace)}`
}

export function offlineCompose(app: ServiceKind) {
  return `services:
  ${app}:
    ports: !reset []
    network_mode: none
`
}

// Check the account both before and after a template closes registration.
export function setupCommand(kind: ServiceKind, namespace?: string) {
  const { probe, finalize } = catalog[kind]
  if (!finalize) return probe
  return `set -e
${probe}
${finalize}
${join(kind, namespace)}
${probe}`
}
