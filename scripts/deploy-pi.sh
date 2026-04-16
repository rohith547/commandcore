#!/usr/bin/env bash
# ============================================================
# CommandCore — Deploy to Raspberry Pi
# Usage: ./scripts/deploy-pi.sh [PI_HOST]
#
# Examples:
#   ./scripts/deploy-pi.sh 192.168.1.100
#   ./scripts/deploy-pi.sh raspberrypi.local
#   PI_HOST=192.168.1.100 ./scripts/deploy-pi.sh
# ============================================================

set -euo pipefail

PI_HOST="${1:-${PI_HOST:-}}"
PI_USER="${PI_USER:-pi}"
PI_DIR="${PI_DIR:-/home/pi/commandcore}"
APP_NAME="commandcore"

# ── Colors ───────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info()    { echo -e "${BLUE}[deploy]${NC} $*"; }
success() { echo -e "${GREEN}[deploy]${NC} ✅ $*"; }
warn()    { echo -e "${YELLOW}[deploy]${NC} ⚠️  $*"; }
error()   { echo -e "${RED}[deploy]${NC} ❌ $*"; exit 1; }

# ── Validate ─────────────────────────────────────────────────
if [[ -z "$PI_HOST" ]]; then
  echo ""
  echo -e "${YELLOW}Usage:${NC} ./scripts/deploy-pi.sh <PI_IP_OR_HOSTNAME>"
  echo ""
  echo "  Examples:"
  echo "    ./scripts/deploy-pi.sh 192.168.1.100"
  echo "    ./scripts/deploy-pi.sh raspberrypi.local"
  echo ""
  echo "  To find your Pi's IP:"
  echo "    ping raspberrypi.local"
  echo "    OR check your router's admin panel"
  echo ""
  exit 1
fi

SSH_TARGET="${PI_USER}@${PI_HOST}"

info "Deploying CommandCore to ${SSH_TARGET}:${PI_DIR}"

# ── Step 1: Check SSH connectivity ───────────────────────────
info "Checking SSH connection..."
if ! ssh -o ConnectTimeout=5 -o BatchMode=yes "$SSH_TARGET" "echo ok" &>/dev/null; then
  error "Cannot connect to ${SSH_TARGET}. Make sure:
  1. Pi is on and connected to the same network
  2. SSH is enabled on the Pi (sudo raspi-config → Interface Options → SSH)
  3. You have SSH key auth set up (or use password auth)"
fi
success "SSH connection OK"

# ── Step 2: Check Node.js on Pi ───────────────────────────────
info "Checking Node.js on Pi..."
NODE_VERSION=$(ssh "$SSH_TARGET" "node --version 2>/dev/null || echo 'not found'")
if [[ "$NODE_VERSION" == "not found" ]]; then
  warn "Node.js not found on Pi. Installing..."
  ssh "$SSH_TARGET" "
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - &&
    sudo apt-get install -y nodejs &&
    node --version
  "
  success "Node.js installed"
else
  success "Node.js ${NODE_VERSION} found"
fi

# ── Step 3: Check/install PM2 ────────────────────────────────
info "Checking PM2 on Pi..."
PM2_CHECK=$(ssh "$SSH_TARGET" "pm2 --version 2>/dev/null || echo 'not found'")
if [[ "$PM2_CHECK" == "not found" ]]; then
  info "Installing PM2 (process manager)..."
  ssh "$SSH_TARGET" "sudo npm install -g pm2"
  success "PM2 installed"
else
  success "PM2 v${PM2_CHECK} found"
fi

# ── Step 4: Sync code to Pi ───────────────────────────────────
info "Syncing code to Pi (rsync)..."
rsync -avz --progress \
  --exclude 'node_modules' \
  --exclude '.env' \
  --exclude 'data/' \
  --exclude 'dist/' \
  --exclude '.git' \
  --exclude '*.log' \
  "$(pwd)/" "${SSH_TARGET}:${PI_DIR}/"
success "Code synced"

# ── Step 5: Install dependencies on Pi ───────────────────────
info "Installing dependencies on Pi..."
ssh "$SSH_TARGET" "cd ${PI_DIR} && npm install --production=false"
success "Dependencies installed"

# ── Step 6: Copy .env if not present on Pi ───────────────────
ENV_EXISTS=$(ssh "$SSH_TARGET" "test -f ${PI_DIR}/.env && echo yes || echo no")
if [[ "$ENV_EXISTS" == "no" ]]; then
  warn ".env not found on Pi — copying from local..."
  scp .env "${SSH_TARGET}:${PI_DIR}/.env"
  success ".env copied"
else
  info ".env already exists on Pi (skipping — edit manually to update)"
fi

# ── Step 7: Run DB migration on Pi ───────────────────────────
info "Running database migration on Pi..."
ssh "$SSH_TARGET" "
  cd ${PI_DIR} &&
  mkdir -p data &&
  npx prisma migrate deploy 2>/dev/null || npx prisma db push --skip-generate
  sqlite3 data/commandcore.db < prisma/migrations/\$(ls prisma/migrations | grep -v migration_lock | head -1)/migration.sql 2>/dev/null || true
"
success "Database ready"

# ── Step 8: Start/restart with PM2 ───────────────────────────
info "Starting CommandCore with PM2..."
ssh "$SSH_TARGET" "
  cd ${PI_DIR} &&
  pm2 describe ${APP_NAME} > /dev/null 2>&1 \
    && pm2 restart ${APP_NAME} \
    || pm2 start 'npx tsx src/index.ts' \
        --name ${APP_NAME} \
        --interpreter none \
        --log /home/pi/commandcore/logs/app.log \
        --time \
        --restart-delay 3000 \
        --max-restarts 10
  pm2 save
"
success "CommandCore is running on Pi via PM2"

# ── Step 9: Set PM2 to start on reboot ───────────────────────
info "Enabling PM2 startup on reboot..."
ssh "$SSH_TARGET" "pm2 startup | tail -1 | bash 2>/dev/null || true"
success "PM2 startup enabled"

# ── Done ─────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}🎉 Deployment complete!${NC}"
echo ""
echo "  Pi address : ${SSH_TARGET}"
echo "  App dir    : ${PI_DIR}"
echo "  Process    : pm2 status"
echo ""
echo "  Useful commands (run on Pi):"
echo "    ssh ${SSH_TARGET}"
echo "    pm2 logs ${APP_NAME}       # live logs"
echo "    pm2 status                 # process status"
echo "    pm2 restart ${APP_NAME}    # restart"
echo "    pm2 stop ${APP_NAME}       # stop"
echo ""
