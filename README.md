# CommandCore

> Your private Telegram-first AI control center. Run automation workflows, monitor jobs, check system health, and manage everything from your iPhone.

---

## Features

- **Telegram-first UX** — all commands from iPhone via Telegram chat
- **Safe action registry** — no arbitrary shell execution; only explicitly registered actions
- **Full job lifecycle** — queued → running → success/failed/cancelled, with logs
- **Alert system** — severity-based alerts with read/unread state
- **AI task support** — mock adapter out of the box, plug in OpenAI/Anthropic easily
- **Natural language** — "run health check", "show failed jobs", "fetch logs"
- **Fastify HTTP API** — optional admin REST API with API key auth
- **Structured logging** — Pino JSON logs with correlation IDs
- **Graceful shutdown** — handles SIGINT/SIGTERM cleanly
- **Docker-ready** — multi-stage Dockerfile + compose
- **BullMQ + Redis** — persistent job queue (in-memory fallback for dev)
- **Prisma + SQLite** — clean migration path to Postgres

---

## Quick Start

### 1. Prerequisites

- Node.js 20+
- Redis (optional, for persistent queues)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram user ID from [@userinfobot](https://t.me/userinfobot)

### 2. Install

```bash
git clone <your-repo>
cd commandcore
npm install
```

### 3. Configure

```bash
cp .env.example .env
# Edit .env with your bot token and Telegram user ID
```

### 4. Set up database

```bash
npm run db:migrate       # create schema
npm run db:seed          # seed initial settings
```

### 5. Run

```bash
npm run dev              # development with hot reload
npm start                # production (after npm run build)
```

---

## Configuration

| Variable | Required | Default | Description |
|---|---|---|---|
| `TELEGRAM_BOT_TOKEN` | ✅ | — | Bot token from @BotFather |
| `TELEGRAM_ALLOWED_USER_IDS` | ✅ | — | Comma-separated user IDs |
| `NODE_ENV` | — | `development` | `development` / `production` / `test` |
| `PORT` | — | `3000` | HTTP server port |
| `LOG_LEVEL` | — | `info` | `trace/debug/info/warn/error/fatal/silent` |
| `DATABASE_URL` | — | `file:./data/commandcore.db` | SQLite or Postgres URL |
| `REDIS_URL` | — | — | Redis URL for BullMQ (e.g. `redis://localhost:6379`) |
| `API_SECRET_KEY` | — | — | API key for admin HTTP endpoints |
| `AI_PROVIDER` | — | `mock` | `mock` / `openai` / `anthropic` |
| `AI_API_KEY` | — | — | API key for AI provider |
| `APP_VERSION` | — | `1.0.0` | Shown in /health and /status |
| `WEBHOOK_DOMAIN` | — | — | HTTPS domain for webhook mode (e.g. `https://example.com`) |
| `WEBHOOK_SECRET` | — | — | Secret for webhook verification |

---

## Telegram Commands

| Command | Description |
|---|---|
| `/start` | Welcome message |
| `/help` | List all commands |
| `/health` | System health check |
| `/status` | Full overview: health + recent jobs + alerts |
| `/jobs [status]` | List jobs (optional filter: queued/running/success/failed/cancelled) |
| `/job <id>` | Full job detail |
| `/run_health_check` | Queue a health check job |
| `/run_ai_task <prompt>` | Queue an AI task |
| `/fetch_logs` | Queue a log fetch job |
| `/send_test_alert` | Create a test alert immediately |
| `/settings` | View current config and registered actions |
| `/cancel_job <id>` | Cancel a queued job |

### Natural Language

| You say | Maps to |
|---|---|
| "run health check" | `/run_health_check` |
| "show failed jobs" | `/jobs failed` |
| "fetch latest logs" | `/fetch_logs` |
| "send test alert" | `/send_test_alert` |
| "check status" | `/status` |
| "show jobs" | `/jobs` |

---

## Architecture

```
src/
├── config/         # Zod-validated env config, typed singleton
├── logger/         # Pino structured logger, context-aware child loggers
├── db/             # Prisma client singleton, health check
├── auth/           # Allowlist service (in-memory from env vars)
├── utils/          # format, retry (exponential backoff), idempotency store
├── actions/        # Safe action registry + typed handlers
│   └── handlers/   # healthCheck, aiTask, fetchLogs, sendTestAlert, summarizeFailures
├── ai/             # Provider interface + mock/openai adapters
├── jobs/           # BullMQ queue, worker, service (lifecycle tracking)
├── alerts/         # Alert CRUD service
├── notifications/  # Telegram notification sender (wraps grammY API)
├── health/         # Health + readiness checker
├── commands/       # Command parser (slash + NL), types
├── bot/            # grammY bot, middleware (auth/rate-limit/logging), handlers
└── api/            # Fastify HTTP server, routes (health/jobs/alerts)
```

**Command flow:**
```
Telegram message
  → updateLoggerMiddleware (attach correlationId)
  → rateLimiterMiddleware (10 cmd/min per user)
  → authMiddleware (allowlist check + audit log)
  → command handler
    → jobService.createJob()
    → [BullMQ or in-memory queue]
    → actionRegistry.execute()
    → mark success/failed
    → notificationSender.sendJobUpdate()
```

---

## Development

```bash
# Start with hot reload
npm run dev

# Type check only
npm run typecheck

# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage

# Prisma studio (DB browser)
npm run db:studio
```

---

## Testing

```bash
npm test                 # run all tests
npm run test:coverage    # with coverage report
```

**Test coverage:**
- Unit: config, auth allowlist, command parser, action registry, retry, format utils, idempotency
- Integration: job lifecycle, alert service, health checker, Fastify API routes
- Bot handlers: command handlers with mocked context, natural language routing

---

## Docker

```bash
# Development with Redis
docker-compose up

# Production build only
docker build -t commandcore .
docker run -p 3000:3000 --env-file .env commandcore
```

---

## Deployment

### Mac / Local
```bash
npm run build
npm start
```

### Raspberry Pi
```bash
# Install Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Clone and setup
git clone <repo> && cd commandcore
npm ci
npm run build
npm run db:migrate:prod

# Run with PM2
npm install -g pm2
pm2 start dist/index.js --name commandcore
pm2 save && pm2 startup
```

### VPS / Cloud
```bash
# With Docker Compose
cp .env.example .env
# Edit .env
docker-compose up -d

# Database migrations
docker-compose exec app npx prisma migrate deploy
```

### Webhook Mode (production)
Set `WEBHOOK_DOMAIN=https://yourdomain.com` and ensure port 443/3000 is accessible. The bot will configure the webhook automatically on startup.

---

## Adding AI Providers

### OpenAI
```env
AI_PROVIDER=openai
AI_API_KEY=sk-your-key-here
```
The `OpenAIProvider` adapter (`src/ai/adapters/openai.ts`) is already implemented using `gpt-4o-mini`.

### Anthropic / Custom
1. Create `src/ai/adapters/anthropic.ts` implementing the `AIProvider` interface
2. Add case to `src/ai/provider.ts`
3. Add `'anthropic'` to the `AI_PROVIDER` enum in `src/config/schema.ts`

---

## Adding New Actions

1. Create `src/actions/handlers/myAction.ts`
2. Register in the file:
```typescript
import { actionRegistry } from '../registry';
actionRegistry.register({
  name: 'my_action',
  description: 'What this action does',
  paramsSchema: z.object({ ... }), // optional
  handler: async (input) => {
    // your logic
    return { success: true, message: 'Done', summary: '✅ Completed' };
  },
});
```
3. Import it in `src/index.ts`:
```typescript
import './actions/handlers/myAction';
```
4. Add a bot command handler in `src/bot/handlers/commands/`

---

## Troubleshooting

**Bot doesn't respond**
- Check `TELEGRAM_BOT_TOKEN` is correct
- Verify your Telegram user ID is in `TELEGRAM_ALLOWED_USER_IDS`
- Check logs: `LOG_LEVEL=debug npm run dev`

**Database errors**
- Run `npm run db:migrate` to ensure schema is up to date
- Check `DATABASE_URL` path is writable

**Jobs stuck in queued**
- If using Redis: verify `REDIS_URL` and Redis is running
- Without Redis: jobs process in-memory on the same process

**"Rate limit exceeded"**
- You sent more than 10 commands/minute — wait 60 seconds

---

## Security Model

- **Allowlist-only access** — only configured Telegram user IDs can use the bot
- **All attempts logged** — unauthorized attempts are logged with user ID (never with sensitive data)
- **No shell execution** — actions are registered TypeScript functions, not shell commands
- **HTML-escaped output** — user input is never rendered raw in Telegram messages
- **API key for HTTP** — admin endpoints require `x-api-key` header
- **Secrets never shown** — `/settings` shows config keys but never values of secrets

---

## Production Hardening Checklist

- [ ] Use PostgreSQL in production (`DATABASE_URL=postgresql://...`)
- [ ] Set `REDIS_URL` for persistent job queues
- [ ] Set `API_SECRET_KEY` for HTTP admin API
- [ ] Set `NODE_ENV=production`
- [ ] Use `LOG_LEVEL=warn` or `info` in production
- [ ] Deploy behind a reverse proxy (nginx) with HTTPS
- [ ] Enable webhook mode with `WEBHOOK_DOMAIN`
- [ ] Set up log rotation or ship logs to a log aggregator
- [ ] Monitor `/health` endpoint with uptime service (UptimeRobot, Better Uptime)
- [ ] Regular database backups for SQLite (`cp data/commandcore.db backup/`)
- [ ] Set resource limits in Docker (`mem_limit`, `cpus`)
- [ ] Rotate `TELEGRAM_BOT_TOKEN` if compromised

---

## Roadmap

- ✅ Anthropic Claude adapter
- ✅ Cron job scheduling (via Telegram: `/addcron`, `/crons`, `/togglecron`, `/delcron`)
- ✅ Alert → Action rules (auto-trigger actions on alerts: `/addrule`, `/rules`)
- ✅ Prometheus metrics endpoint (`GET /metrics`)
- ✅ Webhook triggers for external events (`POST /webhooks/:source`) with GitHub HMAC support
- ✅ AI Daily Digest (`/summary` command + scheduled 5 PM CST)
- Web admin panel (React + tRPC)
- Multi-user support with per-user settings
