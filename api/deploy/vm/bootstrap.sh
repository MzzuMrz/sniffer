#!/usr/bin/env bash
# Prepares a fresh Debian 12 VM (Google Cloud e2-micro, ADR 0039) for deploy.sh. Safe to run again.
#
#   ssh USER@IP 'sudo bash -s' < api/deploy/vm/bootstrap.sh
#
# - 2 GB of swap: the machine has 1 GB of RAM.
# - Docker from Docker's own repository, logs rotated.
# - Automatic security updates.
# - /opt/sniffer, with a Postgres password made here. It never leaves the VM.
# - Two timers: the DuckDNS record every 5 minutes, and a database dump every night (the last 3 kept).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "Run it with sudo." >&2; exit 1; fi
# shellcheck source=/dev/null
. /etc/os-release
if [ "${ID:-}" != "debian" ]; then echo "Made for Debian; this is ${ID:-unknown}." >&2; exit 1; fi

echo "== swap"
if ! swapon --show=NAME --noheadings | grep -q '^/swapfile$'; then
  [ -f /swapfile ] || { fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; }
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/90-sniffer.conf
sysctl -q --system

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl unattended-upgrades >/dev/null
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

echo "== docker"
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null
fi
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'EOF'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
EOF
systemctl enable -q docker
systemctl restart docker

echo "== /opt/sniffer"
install -d -m 700 /opt/sniffer /opt/sniffer/backups
if ! grep -q '^POSTGRES_PASSWORD=' /opt/sniffer/.env 2>/dev/null; then
  umask 077
  echo "POSTGRES_PASSWORD=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')" >> /opt/sniffer/.env
fi
chmod 600 /opt/sniffer/.env

echo "== timers"
cat > /usr/local/bin/sniffer-duckdns <<'EOF'
#!/bin/sh
# Points the DuckDNS name at this VM's address (DuckDNS takes it from the request). The token goes to curl
# through stdin, so it never shows in the process list.
set -eu
[ -f /opt/sniffer/duckdns.env ] || exit 0
. /opt/sniffer/duckdns.env
[ -n "${DUCKDNS_DOMAIN:-}" ] && [ -n "${DUCKDNS_TOKEN:-}" ] || exit 0
answer=$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip="\n' "$DUCKDNS_DOMAIN" "$DUCKDNS_TOKEN" | curl -fsS --max-time 20 -K -)
[ "$answer" = "OK" ] || { echo "DuckDNS answered: $answer" >&2; exit 1; }
EOF
cat > /usr/local/bin/sniffer-backup <<'EOF'
#!/bin/sh
# Tonight's dump of the database; the last 3 stay in /opt/sniffer/backups.
set -eu
cd /opt/sniffer/backups
file="sniffer-$(date -u +%F).dump"
docker exec sniffer-postgres-1 pg_dump -U sniffer -Fc sniffer > "$file.partial"
mv "$file.partial" "$file"
ls -1t sniffer-*.dump | tail -n +4 | xargs -r rm --
EOF
chmod 755 /usr/local/bin/sniffer-duckdns /usr/local/bin/sniffer-backup

cat > /etc/systemd/system/sniffer-duckdns.service <<'EOF'
[Unit]
Description=Point the DuckDNS name at this VM
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/sniffer-duckdns
EOF
cat > /etc/systemd/system/sniffer-duckdns.timer <<'EOF'
[Unit]
Description=Point the DuckDNS name at this VM every 5 minutes
[Timer]
OnBootSec=30s
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/sniffer-backup.service <<'EOF'
[Unit]
Description=Dump Sniffer's database
After=docker.service
[Service]
Type=oneshot
ExecStart=/usr/local/bin/sniffer-backup
EOF
cat > /etc/systemd/system/sniffer-backup.timer <<'EOF'
[Unit]
Description=Dump Sniffer's database every night
[Timer]
OnCalendar=*-*-* 04:30:00 UTC
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable -q --now sniffer-duckdns.timer sniffer-backup.timer

echo
echo "Ready. Next, from your machine: SSH_TARGET=USER@IP api/deploy/vm/deploy.sh"
