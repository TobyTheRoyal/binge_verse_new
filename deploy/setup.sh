#!/usr/bin/env bash
# Run as root on a fresh Ubuntu 24.04 amd64 VPS with SSH on port 22.
set -Eeuo pipefail
cd /opt/binge
source /etc/os-release
[[ $EUID == 0 && $ID == ubuntu && $VERSION_ID == 24.04 && $(dpkg --print-architecture) == amd64 ]] ||
  { echo "Ubuntu 24.04 amd64 und root erforderlich." >&2; exit 1; }
[[ -z ${SSH_CONNECTION:-} || ${SSH_CONNECTION##* } == 22 ]] || exit 1
umask 022
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl ufw unattended-upgrades age rclone openssl nano
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod 0644 /etc/apt/keyrings/docker.asc
cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: amd64
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable --now docker.service apt-daily.timer apt-daily-upgrade.timer
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw default deny incoming
ufw --force enable
chmod 700 /opt/binge release.sh backup.sh
if [[ ! -e .env ]]; then
  install -m 600 .env.example .env
  sed -i "s/^REDIS_PASSWORD=$/REDIS_PASSWORD=$(openssl rand -hex 32)/" .env
fi
install -m 644 bingeverse-backup.service bingeverse-backup.timer /etc/systemd/system/
systemctl daemon-reload
install -d -m 700 /root/.config/rclone
echo "Jetzt /opt/binge/.env einrichten. Sicherung nach der ersten Prüfung aktivieren."
