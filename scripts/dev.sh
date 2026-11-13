#!/usr/bin/env bash
# Threadline end to end on one machine, one command:
#   Postgres and Redis (docker), the API on :8787, and the web with live reload on
#   http://127.0.0.1:5180. The web proxies /api to the API, so page and API share one origin
#   (session cookie and CSRF token work with nothing else to configure).
#
#   scripts/dev.sh                    demo mode: the fictional case 0142, no keys needed
#   DATA_MODE=live scripts/dev.sh     real tokens: needs HELIUS_API_KEY in api/.env
#   DATABASE_URL=… scripts/dev.sh     another database (e.g. one with cases already built)
#
# Ctrl-C stops the API and the web; Postgres and Redis keep running (pnpm services:down in api/).
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
API_PORT=${PORT:-8787}

cd "$ROOT/api"
# Dependencies only the first time (pnpm install again after pulling changes to a lockfile).
[ -d node_modules ] || pnpm install --frozen-lockfile
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && pnpm install --frozen-lockfile)
pnpm services:up
pnpm build >/dev/null

node dist/main.js &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT INT TERM

for _ in $(seq 1 60); do
  if curl -fs "http://127.0.0.1:${API_PORT}/ready" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$API_PID" 2>/dev/null; then echo "the API did not start; see the lines above" >&2; exit 1; fi
  sleep 1
done
echo "API ready on http://127.0.0.1:${API_PORT} (${DATA_MODE:-demo} mode). Web: http://127.0.0.1:5180"

cd "$ROOT/web"
VITE_API_URL=/api THREADLINE_API_TARGET="http://127.0.0.1:${API_PORT}" pnpm dev
