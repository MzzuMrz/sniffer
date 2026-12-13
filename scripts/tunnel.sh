#!/usr/bin/env bash
# Sniffer on the internet through a Cloudflare quick tunnel (deploy/tunnel/docker-compose.yml).
#
#   scripts/tunnel.sh          build, start, and print the public URL   (pnpm tunnel)
#   scripts/tunnel.sh url      print the current URL                    (pnpm tunnel:url)
#   scripts/tunnel.sh logs     follow the API's logs                    (pnpm tunnel:logs)
#   scripts/tunnel.sh down     stop everything; the database is kept    (pnpm tunnel:stop)
#
# Once the tunnel has its URL, the watch service starts with WATCH_PUBLIC_URL=<url>/hooks and a webhook
# secret made for this start: it moves the Helius webhook of the watched addresses there (ADR 0021).
#
# Needs Docker, and in api/.env: HELIUS_API_KEY (live data) and ADMIN_WALLETS (the wallets that test
# without limits). The URL changes every time the tunnel starts.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE="$ROOT/api/.env"
COMPOSE=(docker compose --env-file "$ENV_FILE" -f "$ROOT/deploy/tunnel/docker-compose.yml")

current_url() {
  # No URL yet is not an error (set -e and pipefail would end the script on grep's empty match).
  "${COMPOSE[@]}" logs cloudflared 2>/dev/null | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1 || true
}

case "${1:-up}" in
  url)
    url=$(current_url)
    if [ -z "$url" ]; then echo "the tunnel is not running (pnpm tunnel)" >&2; exit 1; fi
    echo "$url"
    ;;
  logs)
    "${COMPOSE[@]}" logs -f api
    ;;
  down)
    "${COMPOSE[@]}" --profile watch down
    ;;
  up)
    if ! docker info >/dev/null 2>&1; then echo "Docker is not running: open Docker Desktop and try again." >&2; exit 1; fi
    if [ ! -f "$ENV_FILE" ]; then echo "Missing api/.env (HELIUS_API_KEY and ADMIN_WALLETS)." >&2; exit 1; fi
    if ! grep -q '^HELIUS_API_KEY=.' "$ENV_FILE"; then echo "api/.env has no HELIUS_API_KEY: live mode cannot start." >&2; exit 1; fi
    if ! grep -q '^ADMIN_WALLETS=.' "$ENV_FILE"; then
      echo "Note: api/.env has no ADMIN_WALLETS, so nobody tests without limits. Add: ADMIN_WALLETS=<your wallet address>"
    fi
    echo "Building and starting (the first time takes a few minutes)…"
    "${COMPOSE[@]}" up -d --build
    echo "Waiting for the tunnel…"
    url=""
    for _ in $(seq 1 60); do
      url=$(current_url)
      [ -n "$url" ] && break
      sleep 2
    done
    if [ -z "$url" ]; then echo "The tunnel did not give a URL. See: docker compose -f deploy/tunnel/docker-compose.yml logs cloudflared" >&2; exit 1; fi
    echo "Waiting for the API through the tunnel (new tunnels take up to a minute to resolve)…"
    for _ in $(seq 1 60); do
      if curl -fs "$url/api/ready" >/dev/null 2>&1; then break; fi
      sleep 2
    done
    if curl -fs "$url/api/ready" >/dev/null 2>&1; then
      # Alerts: the watch service, with this start's URL and a secret made now (never written to a file).
      secret=$(openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
      # --build: the watcher is in its own profile, so the build above did not rebuild it.
      if WATCH_PUBLIC_URL="$url/hooks" WATCH_WEBHOOK_AUTH="$secret" "${COMPOSE[@]}" --profile watch up -d --build watcher; then
        echo "Alerts: the watch service is up; Helius webhooks arrive at $url/hooks/webhooks/helius"
      else
        echo "Note: the watch service did not start, so no alerts are written (pnpm tunnel:logs, or docker compose logs watcher)." >&2
      fi
      echo
      echo "Sniffer is online: $url"
      echo "Stop it with: pnpm tunnel:stop"
    else
      echo "The tunnel is up but the API does not answer yet: $url (try again in a minute, or pnpm tunnel:logs)" >&2
      exit 1
    fi
    ;;
  *)
    echo "usage: scripts/tunnel.sh [up|url|logs|down]" >&2
    exit 2
    ;;
esac
