#!/usr/bin/env bash
# Builds the API image on this machine, sends it to the VM over SSH and starts the stack (ADR 0039). The VM
# was prepared once with bootstrap.sh. api/deploy/vm/.env (git ignores it; see .env.example) holds the
# variables. Nothing here prints a secret.
#
#   SSH_TARGET=USER@IP api/deploy/vm/deploy.sh                 build, send, start, wait for /health
#   SSH_TARGET=USER@IP api/deploy/vm/deploy.sh status          containers, the API's last lines, memory, disk
#   SSH_TARGET=USER@IP api/deploy/vm/deploy.sh logs [name]     follow a container (default: the API)
#   SSH_TARGET=USER@IP api/deploy/vm/deploy.sh study --count --credits 60000
#                                                              a study run in its own container, with the
#                                                              flags of pnpm study:run; then: logs sniffer-study
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
env_file="$here/.env"
: "${SSH_TARGET:?Set SSH_TARGET=USER@IP of the VM}"

remote() { ssh -o BatchMode=yes "$SSH_TARGET" "$@"; }
compose="cd /opt/sniffer && sudo docker compose --env-file .env --env-file api.env"
value() { sed -n "s/^$1=//p" "$env_file" | tail -n 1; }

check_env() {
  [ -f "$env_file" ] || { echo "Missing $env_file: copy .env.example next to it and fill it." >&2; exit 1; }
  if git -C "$root" ls-files --error-unmatch "$env_file" >/dev/null 2>&1; then
    echo "$env_file is tracked by git: take it out of the index first." >&2; exit 1
  fi
  local missing=""
  for key in API_HOST ORIGIN_SECRET HELIUS_API_KEY CORS_ORIGINS AUTH_DOMAIN AUTH_URI; do
    [ -n "$(value "$key")" ] || missing="$missing $key"
  done
  if [ "$(value COINGECKO_ENABLED)" = true ] && [ -z "$(value COINGECKO_API_KEY)" ]; then
    missing="$missing COINGECKO_API_KEY"
  fi
  [ -z "$missing" ] || { echo "Empty in $env_file:$missing" >&2; exit 1; }
  [[ "$(value ORIGIN_SECRET)" =~ ^[0-9a-f]{64,}$ ]] || { echo "ORIGIN_SECRET: 64+ hex characters (openssl rand -hex 32)." >&2; exit 1; }
}

# Only filled assignments go; DuckDNS's two lines go to their own file, so the API never gets the token.
send_env() {
  grep -E '^[A-Z][A-Z0-9_]*=.+' "$env_file" | grep -v '^DUCKDNS_' | remote "sudo sh -c 'umask 077; cat > /opt/sniffer/api.env'"
  { grep -E '^DUCKDNS_[A-Z]+=.+' "$env_file" || true; } | remote "sudo sh -c 'umask 077; cat > /opt/sniffer/duckdns.env'"
}

up() {
  check_env
  local sha tag image host
  sha=$(git -C "$root" rev-parse --short=12 HEAD)
  tag="$sha"
  [ -z "$(git -C "$root" status --porcelain -- api web/js)" ] || tag="$sha-dirty-$(date -u +%Y%m%d%H%M%S)"
  image="sniffer-api:$tag"
  host=$(value API_HOST)

  echo "== build $image (linux/amd64)"
  docker buildx build --platform linux/amd64 -f "$root/api/Dockerfile" -t "$image" --load "$root"

  echo "== send it to the VM"
  docker save "$image" | gzip -1 | remote "gunzip | sudo docker load"
  remote "sudo tee /opt/sniffer/compose.yaml >/dev/null" < "$here/compose.yaml"
  remote "sudo tee /opt/sniffer/Caddyfile >/dev/null" < "$here/Caddyfile"
  send_env
  remote "cd /opt/sniffer && sudo sed -i '/^API_IMAGE=/d' .env && echo 'API_IMAGE=$image' | sudo tee -a .env >/dev/null"

  echo "== start"
  remote "sudo systemctl start sniffer-duckdns.service" || echo "DuckDNS did not take the update: look at its token and name." >&2
  remote "$compose up -d --remove-orphans"
  # The Caddyfile is mounted: a changed one takes effect on reload.
  remote "$compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1" || true
  # The image running and the one before it stay; older ones go.
  remote "sudo docker images sniffer-api --format '{{.Repository}}:{{.Tag}}' | tail -n +3 | xargs -r sudo docker rmi >/dev/null 2>&1 || true"

  echo "== https://$host/health"
  for _ in $(seq 1 36); do
    if curl -fsS --max-time 5 "https://$host/health" >/dev/null 2>&1; then echo "Up."; return 0; fi
    sleep 5
  done
  echo "Not answering after 3 minutes. Look at: deploy.sh status" >&2
  return 1
}

case "${1:-up}" in
  up) up ;;
  status) remote "$compose ps; echo; sudo docker logs --tail 30 sniffer-api-1 2>&1; echo; free -m; df -h /" ;;
  logs) remote "sudo docker logs --tail 100 -f ${2:-sniffer-api-1}" ;;
  study)
    shift
    [ $# -gt 0 ] || { echo "Which steps? e.g. study --count --credits 60000 (see api/src/tools/study.ts)" >&2; exit 2; }
    remote "sudo docker rm -f sniffer-study >/dev/null 2>&1; $compose run -d --name sniffer-study api dist/tools/study.js $(printf '%q ' "$@")"
    echo "Running. Follow it: SSH_TARGET=$SSH_TARGET $0 logs sniffer-study" ;;
  *) echo "Unknown command: $1 (up, status, logs, study)" >&2; exit 2 ;;
esac
