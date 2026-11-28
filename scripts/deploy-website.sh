#!/usr/bin/env bash
# =============================================================================
# deploy-website.sh — Full manual deploy for satset-notetaking (CF Pages)
#
# Usage:
#   bash scripts/deploy-website.sh
#   bash scripts/deploy-website.sh --skip-build      # redeploy existing dist/
#
# Deploys exactly the committed HEAD: a dirty working tree is refused.
#
# Requires:
#   - .env in the repo root with CF_API_TOKEN and CF_ACCOUNT_ID
#   - wrangler.toml with the real D1 database_id (see wrangler.example.toml)
#   - bun installed globally
# =============================================================================

set -euo pipefail

# ── Colours ──────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

step()  { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()    { echo -e "${GREEN}✔ $*${RESET}"; }
warn()  { echo -e "${YELLOW}⚠ $*${RESET}"; }
die()   { echo -e "${RED}✖ $*${RESET}" >&2; exit 1; }

# ── Parse flags ──────────────────────────────────────────────────────────────
SKIP_BUILD=false
for arg in "$@"; do
  case $arg in
    --skip-build) SKIP_BUILD=true ;;
    *) die "Unknown argument: $arg" ;;
  esac
done

# ── Load .env ─────────────────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"

[[ -f "$ENV_FILE" ]] || die ".env not found at $ENV_FILE"

# Export only the CF vars we need (safe: grep-filtered)
set -a
# shellcheck disable=SC2046
eval $(grep -E '^(CF_API_TOKEN|CF_ACCOUNT_ID)=' "$ENV_FILE")
set +a

[[ -z "${CF_API_TOKEN:-}" ]] && die "CF_API_TOKEN is not set in .env"
[[ -z "${CF_ACCOUNT_ID:-}" ]] && die "CF_ACCOUNT_ID is not set in .env"

CF_PROJECT_NAME="satset-notetaking"
CF_BRANCH="main"

echo -e "\n${BOLD}╔══════════════════════════════════════════╗"
echo -e   "║  Satset Notetaking — Manual Deploy       ║"
echo -e   "╚══════════════════════════════════════════╝${RESET}"
echo -e   "  Project : ${CYAN}$CF_PROJECT_NAME${RESET}"
echo -e   "  Branch  : ${CYAN}$CF_BRANCH${RESET}"
BUILD_START=$(date +%s)
cd "$ROOT_DIR"

# ── Step 1: Clean tree and predeploy check ───────────────────────────────────
step "1/4  Working tree and predeploy check"
GIT_STATUS=$(git status --porcelain)
if [[ -n "$GIT_STATUS" ]]; then
  git status --short >&2
  die "Working tree is dirty. Commit or discard these changes, then deploy again."
fi
ok "Working tree clean at $(git rev-parse --short HEAD)"

# Installs the wrangler version bun.lock pins; without node_modules, `bun x wrangler` would
# download whatever is latest.
bun install --frozen-lockfile

CLOUDFLARE_API_TOKEN="$CF_API_TOKEN" \
CLOUDFLARE_ACCOUNT_ID="$CF_ACCOUNT_ID" \
  bash "$ROOT_DIR/scripts/predeploy-check.sh" --root "$ROOT_DIR" \
  || die "Predeploy check failed; see the reason above."

# ── Step 2: Typecheck ─────────────────────────────────────────────────────────
step "2/4  Typecheck (tsc --noEmit)"
if ! bun x tsc --noEmit --project apps/web/tsconfig.json 2>&1; then
  die "Typecheck failed — fix type errors before deploying."
fi
ok "Typecheck passed"

# ── Step 3: Build ─────────────────────────────────────────────────────────────
step "3/4  Build"
if [[ "$SKIP_BUILD" == "true" ]]; then
  warn "Skipping build (--skip-build flag set)"
  [[ -d "$ROOT_DIR/apps/web/dist" ]] || die "apps/web/dist/ does not exist — cannot skip build"
  ok "Using existing apps/web/dist/"
else
  BUILD_START=$(date +%s)
  if ! bun run build; then
    die "Build failed — see output above."
  fi

  BUILD_END=$(date +%s)
  BUILD_SECS=$((BUILD_END - BUILD_START))
  ok "Build complete in ${BUILD_SECS}s"

  # Sanity check: apps/web/dist/index.html must exist
  [[ -f "$ROOT_DIR/apps/web/dist/index.html" ]] || die "apps/web/dist/index.html missing after build"

  # Print bundle sizes for the main JS chunks
  echo ""
  echo "  Bundle sizes:"
  (set +o pipefail; find "$ROOT_DIR/apps/web/dist/assets" -name "*.js" -not -name "*.map" -print0 | xargs -0 du -sh 2>/dev/null | sort -rh | head -8 | sed 's/^/    /')
fi

# ── Step 4: Deploy to Cloudflare Pages ───────────────────────────────────────
step "4/4  Deploy to Cloudflare Pages"
DEPLOY_START=$(date +%s)

# Inside `if` so set -e does not exit before the failure output is printed.
DEPLOY_EXIT=0
if ! DEPLOY_OUTPUT=$(
  CLOUDFLARE_API_TOKEN="$CF_API_TOKEN" \
  CLOUDFLARE_ACCOUNT_ID="$CF_ACCOUNT_ID" \
  bun x wrangler pages deploy apps/web/dist \
    --project-name "$CF_PROJECT_NAME" \
    --branch "$CF_BRANCH" \
    --commit-hash "$(git rev-parse HEAD)" \
    2>&1
); then
  DEPLOY_EXIT=1
fi
DEPLOY_END=$(date +%s)
DEPLOY_SECS=$((DEPLOY_END - DEPLOY_START))

if [[ $DEPLOY_EXIT -ne 0 ]]; then
  echo "$DEPLOY_OUTPUT"
  die "Deployment failed"
fi

echo "$DEPLOY_OUTPUT" | grep -E "(Uploading|Deploying|Deployment|Error|error|WARNING)" || true

# Extract deployment URL
DEPLOY_URL=$(echo "$DEPLOY_OUTPUT" | grep -oE 'https://[a-z0-9]+\.satset-notetaking\.pages\.dev' | head -1 || true)

ok "Deployed in ${DEPLOY_SECS}s"

# Purge Cloudflare CDN Edge Cache for custom domain
if [[ -n "${CF_API_TOKEN:-}" ]]; then
  step "Purging Cloudflare Edge Cache for satset.belajarcarabelajar.com"
  ZONE_ID=$(curl -sS -H "Authorization: Bearer $CF_API_TOKEN" "https://api.cloudflare.com/client/v4/zones?name=belajarcarabelajar.com" | grep -oE '"id":"[a-f0-9]{32}"' | head -1 | cut -d'"' -f4 || true)
  if [[ -z "$ZONE_ID" ]]; then
    warn "Cache purge skipped: zone belajarcarabelajar.com not found for this token"
  else
    # Only this site's host: the zone also serves other belajarcarabelajar.com sites.
    PURGE_RESPONSE=$(curl -sS -X POST -H "Authorization: Bearer $CF_API_TOKEN" -H "Content-Type: application/json" --data '{"hosts":["satset.belajarcarabelajar.com"]}' "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/purge_cache" 2>&1 || true)
    if echo "$PURGE_RESPONSE" | grep -Eq '"success":[[:space:]]*true'; then
      ok "Cloudflare Edge Cache purged for satset.belajarcarabelajar.com"
    else
      warn "Cache purge failed; the deploy is live but cached pages may be stale. API response:"
      printf '    %s\n' "$PURGE_RESPONSE"
    fi
  fi
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}╔══════════════════════════════════════════╗"
echo -e   "║  ✅  Deploy Complete!                    ║"
echo -e   "╚══════════════════════════════════════════╝${RESET}"
echo -e   "  Preview URL : ${CYAN}${DEPLOY_URL:-https://satset-notetaking.pages.dev}${RESET}"
echo -e   "  Production  : ${CYAN}https://satset.belajarcarabelajar.com${RESET}"
echo -e   "  Total time  : $((DEPLOY_END - BUILD_START + 0))s (build + deploy)"
echo ""
