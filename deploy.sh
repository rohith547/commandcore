#!/usr/bin/env bash
# CommandCore — Raspberry Pi Deploy Script
# Usage: ./deploy.sh

set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; }
step()    { echo -e "\n${BOLD}${CYAN}▶ $*${NC}"; }

echo -e "\n${BOLD}${GREEN}╔══════════════════════════════════╗${NC}"
echo -e "${BOLD}${GREEN}║   CommandCore — Deploy Script    ║${NC}"
echo -e "${BOLD}${GREEN}╚══════════════════════════════════╝${NC}\n"

# ── 1. Check prerequisites ─────────────────────────────────────────────────────
step "Checking prerequisites"

if ! command -v node &>/dev/null; then
  error "Node.js is not installed. Please install Node.js >= 18."
  exit 1
fi

NODE_VER=$(node -e "process.stdout.write(process.versions.node)")
NODE_MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 18 ]; then
  error "Node.js >= 18 required (found $NODE_VER)."
  exit 1
fi
success "Node.js $NODE_VER ✓"

if ! command -v npm &>/dev/null; then
  error "npm is not installed."
  exit 1
fi
success "npm $(npm --version) ✓"

if ! command -v git &>/dev/null; then
  warn "git not found — skipping git checks"
else
  success "git $(git --version | awk '{print $3}') ✓"
fi

# ── 2. Install dependencies ────────────────────────────────────────────────────
step "Installing dependencies (npm ci --production)"
npm ci --production
success "Dependencies installed"

# ── 3. Build ───────────────────────────────────────────────────────────────────
step "Building TypeScript"
npm run build
success "Build complete"

# ── 4. Run migrations ─────────────────────────────────────────────────────────
step "Running Prisma migrations"
npx prisma migrate deploy
success "Migrations applied"

# ── 5. Generate Prisma client ─────────────────────────────────────────────────
step "Generating Prisma client"
npx prisma generate
success "Prisma client generated"

# ── 6. Set up PM2 ─────────────────────────────────────────────────────────────
step "Checking PM2"
if ! command -v pm2 &>/dev/null; then
  warn "PM2 not found — installing globally"
  npm install -g pm2
  success "PM2 installed"
else
  success "PM2 $(pm2 --version) ✓"
fi

# ── 7. Start / restart app ────────────────────────────────────────────────────
step "Starting CommandCore via PM2"
if pm2 describe commandcore &>/dev/null; then
  pm2 restart commandcore
  success "CommandCore restarted"
else
  pm2 start ecosystem.config.js
  success "CommandCore started"
fi

# ── 8. Save PM2 process list ──────────────────────────────────────────────────
step "Saving PM2 process list"
pm2 save
success "PM2 process list saved"

# ── 9. Done ────────────────────────────────────────────────────────────────────
echo -e "\n${BOLD}${GREEN}✅  Deploy complete!${NC}"
echo -e "${CYAN}Tip:${NC} In Telegram, send ${BOLD}/start${NC} to your bot to verify it's running."
echo -e "${CYAN}Tip:${NC} Run ${BOLD}pm2 logs commandcore${NC} to tail live logs."
echo -e "${CYAN}Tip:${NC} Run ${BOLD}pm2 startup${NC} once to enable auto-start on reboot.\n"
