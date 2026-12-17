#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
cd /opt/binge
exec 9>/run/lock/bingeverse.lock
flock -w 300 9
export RCLONE_CONFIG=/root/.config/rclone/binge.conf
remote='binge:BingeVerse-Backups'
name="bingeverse-$(date -u +%Y%m%dT%H%M%SZ).json.age"
tmp=$(mktemp)
trap 'rm -f -- "$tmp"' EXIT
docker compose exec -T app node dist-server/server/account.js export |
  age -R backup.recipient > "$tmp"
rclone copyto --immutable "$tmp" "$remote/$name"
# Verify ciphertext by reading it back. Retention runs only after successful verification.
rclone cat "$remote/$name" | cmp - "$tmp"
rclone delete "$remote" --include '/bingeverse-????????T??????Z.json.age' --min-age 35d
echo "Sicherung geprüft: $name"
