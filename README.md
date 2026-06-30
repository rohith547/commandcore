# CommandCore

> **A Telegram-first AI control center that orchestrates a fleet of bots and automation pipelines from one place.**

Instead of managing a dozen separate bots, CommandCore is the single hub I message to run, monitor, and control all of them — built production-grade in TypeScript and deployed 24/7 on a Raspberry Pi.

---

## The problem

I run many automation bots (rent tracking, deal hunting, content drafting, alerts). Managing each one separately — checking logs, triggering runs, changing config — doesn't scale. I needed **one interface to rule them all**.

## What it does

- 🎛️ **Central command** — one Telegram chat routes intents to the right bot/pipeline via inline-keyboard menus (no typing commands to remember).
- 🤖 **AI routing** — an LLM interprets natural requests and maps them to actions.
- 🗄️ **Durable state** — everything persists in PostgreSQL via Prisma, so the hub restarts cleanly with zero memory loss.
- 📊 **Monitoring & logs** — health checks and PM2-managed logs surfaced on demand.
- 🔒 **Safe by design** — every handler wrapped in error handling; secrets in env, never in code.

## How it works

```
Telegram message
      │
      ▼
 Intent router (LLM) ──► specialized handler ──► action (run bot / fetch status / update config)
      │                                              │
      ▼                                              ▼
 inline-keyboard UX                        PostgreSQL (Prisma) — persisted state
```

## Tech stack

`Node.js` · `TypeScript` · `Prisma ORM` · `PostgreSQL` · `OpenAI / Anthropic` · `Docker` · `PM2` · `Jest`

## Engineering highlights

- **Restart-safe architecture** — all state in Postgres; the bot survives reboots and redeploys without losing context.
- **Type-safe end to end** — strict TypeScript, ESLint, Jest with coverage, `typecheck` in CI.
- **Self-hosted production** — Dockerized and run under PM2 on a Raspberry Pi (`ecosystem.config.js`, `deploy.sh`), with Pi-specific setup documented in `PI-SETUP.md`.
- **Inline-keyboard UX** — users tap, never type freeform — fewer errors, faster control.

## Run it

```bash
npm install
cp .env.example .env          # add TELEGRAM_BOT_TOKEN, DATABASE_URL, OPENAI/ANTHROPIC key
npm run db:migrate            # apply Prisma migrations
npm run dev                   # hot-reload dev
# production:
npm run build && npm run pm2:start
```

## Status

**Live in production** on a Raspberry Pi, running continuously. Deployed via Docker + PM2.
