#!/usr/bin/env bash
# Installs api/ dependencies at the start of a remote Claude Code session.
# Idempotent: does nothing locally, and nothing when dependencies are already current.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/api"
STAMP="$API_DIR/node_modules/.api-setup-stamp"

if [ ! -f "$API_DIR/package.json" ]; then
  exit 0
fi

cd "$API_DIR"

# Fast path: the last install is newer than the manifest and the lockfile.
if [ -f "$STAMP" ] && [ ! package.json -nt "$STAMP" ] \
  && { [ ! -f pnpm-lock.yaml ] || [ ! pnpm-lock.yaml -nt "$STAMP" ]; }; then
  exit 0
fi

# Everything below logs to stderr so it stays out of the session context.
if ! command -v pnpm >/dev/null 2>&1; then
  corepack enable pnpm >&2 2>/dev/null || npm install --global pnpm >&2
fi

if [ -f pnpm-lock.yaml ]; then
  pnpm install --frozen-lockfile --prefer-offline >&2
else
  pnpm install >&2
fi

touch "$STAMP"
