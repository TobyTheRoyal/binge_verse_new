#!/usr/bin/env bash
# Forced SSH command for the dedicated CI key. Only trusted builds may be sent.
set -Eeuo pipefail
cd /opt/binge
exec 9>/run/lock/bingeverse.lock
flock -w 300 9
docker compose config -q
current=$(docker image inspect -f '{{.Id}}' bingeverse:current 2>/dev/null || true)
previous=$(docker image inspect -f '{{.Id}}' bingeverse:previous 2>/dev/null || true)
if [[ ${1:-} == rollback && -z ${SSH_ORIGINAL_COMMAND:-} ]]; then
  [[ -n $previous ]] || { echo "Keine vorherige Version." >&2; exit 1; }
  next=$previous
elif [[ ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
  tag=bingeverse:${BASH_REMATCH[1]}
  docker image load --quiet
  next=$(docker image inspect -f '{{.Id}}' "$tag")
  [[ $(docker image inspect -f '{{.Os}}/{{.Architecture}}' "$tag") == linux/amd64 ]]
else
  echo "Unbekannter Befehl." >&2
  exit 1
fi

start() {
  docker image tag "$1" bingeverse:current &&
    docker compose up -d --wait --wait-timeout 160
}

if ! start "$next"; then
  echo "Start fehlgeschlagen." >&2
  if [[ -n $current && $current != "$next" ]]; then
    echo "Starte vorheriges Image." >&2
    start "$current"
  fi
  exit 1
fi
if [[ -n $current && $current != "$next" ]]; then
  docker image tag "$current" bingeverse:previous
fi
if [[ -n ${tag:-} ]]; then docker image rm "$tag" >/dev/null; fi
# Only discard the superseded, now untagged BingeVerse image.
if [[ -n $previous && $previous != "$current" && $previous != "$next" ]]; then
  if [[ $(docker image inspect -f '{{len .RepoTags}}' "$previous" 2>/dev/null || true) == 0 ]]; then
    docker image rm "$previous" >/dev/null || true
  fi
fi
docker compose ps
