# CommandCore — Raspberry Pi Setup Guide

## Requirements
- Raspberry Pi 3B+ or newer
- Raspberry Pi OS (64-bit recommended)
- 4GB+ SD card

---

## 1. Install Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

Verify:
```bash
node --version   # should print v20.x.x
npm --version
```

---

## 2. Install Ollama (local AI)

```bash
curl -fsSL https://ollama.com/install.sh | sh
sudo systemctl enable ollama
ollama pull llama3.2
```

Test it:
```bash
ollama run llama3.2 "say hello"
```

---

## 3. Copy Project to Pi

**Option A — SCP from your Mac:**
```bash
# On your Mac:
scp -r /path/to/commandcore pi@raspberrypi.local:~/commandcore
```

**Option B — Git clone (if you have a repo):**
```bash
# On the Pi:
git clone https://github.com/youruser/commandcore.git ~/commandcore
```

---

## 4. Configure Environment

```bash
cd ~/commandcore
cp .env.example .env
nano .env   # fill in your values
```

Required values:

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | From @BotFather on Telegram |
| `TELEGRAM_ALLOWED_USER_IDS` | Your Telegram user ID (comma-separated) |
| `GOOGLE_CLIENT_ID` | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | From Google Cloud Console |
| `VAULT_SECRET` | Any long random string for encryption |
| `AI_PROVIDER` | Set to `ollama` for local AI |

Optional Ollama settings (defaults shown):
```
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
```

---

## 5. Deploy

```bash
chmod +x deploy.sh
./deploy.sh
```

The script will:
1. Check Node.js >= 18
2. Install production dependencies
3. Build TypeScript
4. Run database migrations
5. Generate Prisma client
6. Install PM2 (if not present)
7. Start/restart CommandCore under PM2
8. Save the PM2 process list

---

## 6. Enable PM2 on Reboot

```bash
pm2 startup
# Run the command it prints (usually: sudo env PATH=... pm2 startup systemd ...)
pm2 save
```

---

## 7. Connect Gmail

In Telegram, send `/emailauth` and follow the OAuth instructions.  
Then send `/emailtoken <paste-code>` with the code from Google.

---

## Useful Commands

```bash
pm2 status                # check if running
pm2 logs commandcore      # view live logs
pm2 restart commandcore   # restart bot
pm2 stop commandcore      # stop bot
./deploy.sh               # full redeploy after updates
```

Check bot health from Telegram:
```
/status       — full system overview
/pistatus     — Pi-specific: uptime, DB size, Ollama & Gmail status
/sysmon       — CPU, RAM, disk & temperature
```

---

## Updating CommandCore

```bash
cd ~/commandcore
git pull           # or scp new files from your Mac
./deploy.sh
```

The deploy script handles everything: build, migrate, restart.

---

## Troubleshooting

**Bot not responding:**
```bash
pm2 logs commandcore --lines 50
```

**Ollama offline (`/pistatus` shows ❌):**
```bash
sudo systemctl start ollama
ollama list   # verify models are downloaded
```

**Gmail not connected:**  
Send `/emailauth` in Telegram and redo the OAuth flow.

**Database errors:**
```bash
npx prisma migrate status
npx prisma migrate deploy
```

**Port conflicts (Fastify API):**  
Set `PORT=3001` in `.env` if port 3000 is taken.
