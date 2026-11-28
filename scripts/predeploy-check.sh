#!/usr/bin/env bash
# predeploy-check.sh: refuses a production deploy from a setup that would ship a fork's placeholder
# D1 binding or a Pages project without the creator secret.
#
# Usage: bash scripts/predeploy-check.sh [--root <dir>]
# Env:   WRANGLER_CMD overrides the wrangler command (default "bun x wrangler").
# Exit:  0 when every check passes, 1 with one reason line on stderr otherwise.

set -euo pipefail

PROJECT_NAME="satset-notetaking"
PLACEHOLDER_ID="00000000-0000-0000-0000-000000000000"

fail() { echo "predeploy-check: $*" >&2; exit 1; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --root)
      [[ $# -ge 2 ]] || fail "--root needs a directory"
      ROOT="$2"
      shift 2
      ;;
    *) fail "unknown argument: $1" ;;
  esac
done
[[ -d "$ROOT" ]] || fail "root directory not found: $ROOT"

TOML="$ROOT/wrangler.toml"
[[ -f "$TOML" ]] || fail "wrangler.toml not found in $ROOT (copy wrangler.example.toml and set your D1 database_id)"

# Ids are kept in variables and compared, never echoed: they identify the production database.
# TOML allows basic ("...") and literal ('...') strings, padding and a trailing comment; a UUID has no '#'.
ID_LINES="$(grep -E '^[[:space:]]*database_id[[:space:]]*=' "$TOML" || true)"
[[ -n "$ID_LINES" ]] || fail "wrangler.toml has no database_id line"
while IFS= read -r line; do
  value="${line#*=}"
  value="${value%%#*}"
  value="$(printf '%s' "$value" | tr -d "\"'[:space:]")"
  [[ -n "$value" ]] || fail "wrangler.toml has an empty database_id"
  [[ "$value" != "$PLACEHOLDER_ID" ]] || fail "wrangler.toml database_id is the all-zero placeholder from wrangler.example.toml"
done <<< "$ID_LINES"

read -r -a WRANGLER <<< "${WRANGLER_CMD:-bun x wrangler}"
if ! SECRETS="$(cd "$ROOT" && "${WRANGLER[@]}" pages secret list --project-name "$PROJECT_NAME" < /dev/null 2>&1)"; then
  fail "wrangler pages secret list failed for $PROJECT_NAME (not authenticated, or no access to the project)"
fi
grep -Eq '(^|[^A-Za-z0-9_])CREATOR_USER_ID([^A-Za-z0-9_]|$)' <<< "$SECRETS" \
  || fail "Pages project $PROJECT_NAME does not list the CREATOR_USER_ID secret"

echo "predeploy-check: ok"
