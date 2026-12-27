/**
 * Deletes everything an app with a machine of its own created through Docker.
 * Nothing else lives there except Innkeep's metrics collector.
 */
export const wipe = `docker service ls -q 2>/dev/null | xargs -r docker service rm >/dev/null
if test "$(docker info --format '{{.Swarm.LocalNodeState}}')" = active; then docker swarm leave --force >/dev/null; fi
metrics=$(docker ps -aq --filter label=com.docker.compose.project=innkeep-metrics)
for container in $(docker ps -aq); do
  if ! echo "$metrics" | grep -qx "$container"; then docker rm -fv "$container" >/dev/null; fi
done
docker volume prune -af >/dev/null
docker network prune -f >/dev/null
docker image prune -af >/dev/null
docker builder prune -af >/dev/null`
