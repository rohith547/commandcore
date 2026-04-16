#!/usr/bin/env bash
# ============================================================
# CommandCore — First-time Pi Setup
# Run this ON the Pi once via SSH to prepare it
#
# Usage:
#   ssh pi@<PI_IP>
#   curl -s https://raw.githubusercontent.com/... | bash
#   OR copy and run manually
# ============================================================

set -euo pipefail

echo "🔧 Setting up CommandCore environment on Raspberry Pi..."

# Update packages
sudo apt-get update -y

# Install Node.js 20
if ! command -v node &>/dev/null; then
  echo "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

# Install SQLite CLI
if ! command -v sqlite3 &>/dev/null; then
  echo "Installing sqlite3..."
  sudo apt-get install -y sqlite3
fi

# Install PM2
if ! command -v pm2 &>/dev/null; then
  echo "Installing PM2..."
  sudo npm install -g pm2
fi

# Create app directory
mkdir -p /home/pi/commandcore/data
mkdir -p /home/pi/commandcore/logs

echo ""
echo "✅ Pi is ready for CommandCore deployment!"
echo ""
echo "Now run from your Mac:"
echo "  ./scripts/deploy-pi.sh <YOUR_PI_IP>"
echo ""
