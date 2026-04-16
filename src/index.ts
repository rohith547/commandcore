import { getConfig } from './config';
import { createLogger } from './logger';
import { connectDb, disconnectDb } from './db/client';
import { getAllowlistService } from './auth/allowlist';
import { createBot, startBot, stopBot } from './bot';
import { createServer, startServer, stopServer } from './api/server';
import { startWorker, stopWorker } from './jobs/worker';
import { closeQueue } from './jobs/queue';
import { startAppWatcher, stopAppWatcher } from './monitor/watcher';
import { startMorningBriefing } from './briefing/scheduler';
import { startCronRunner, stopCronRunner } from './cron/runner';
import { startDailyDigest } from './digest/scheduler';
import { startSysMonitor, stopSysMonitor } from './sysmon/service';
import { startPingRunner, stopPingRunner } from './pings/service';
import { startReminderRunner, stopReminderRunner } from './reminders/service';
import { startRssRunner, stopRssRunner } from './rss/service';
import { startPriceWatcher, stopPriceWatcher } from './prices/service';
import { startProcessWatcher, stopProcessWatcher } from './processwatcher/service';
import { startAppointmentNagger, stopAppointmentNagger } from './appointments/service';
import { startBackupRunner, stopBackupRunner } from './backup/service';
import { startCalendarSync, stopCalendarSync } from './calendar/service';

// Register all action handlers (side-effect imports)
import './actions/handlers/healthCheck';
import './actions/handlers/aiTask';
import './actions/handlers/fetchLogs';
import './actions/handlers/sendTestAlert';
import './actions/handlers/summarizeFailures';
import './actions/handlers/restartService';
import './actions/handlers/deployCode';
import './actions/handlers/diskCleanup';
import './actions/handlers/sendFile';

import { type Bot, type Context } from 'grammy';
import { type FastifyInstance } from 'fastify';

const log = createLogger('app');

async function main(): Promise<void> {
  const config = getConfig();

  log.info(
    {
      version: config.APP_VERSION,
      env: config.NODE_ENV,
      port: config.PORT,
      aiProvider: config.AI_PROVIDER,
    },
    '🚀 CommandCore starting'
  );

  // Initialize allowlist
  getAllowlistService(config);

  // Connect to database
  await connectDb();

  // Start job worker (no-op if Redis not configured)
  const worker = startWorker();

  // Create HTTP server
  const app = createServer(config);

  // Create Telegram bot
  const bot = createBot(config);

  // Graceful shutdown
  let isShuttingDown = false;

  async function gracefulShutdown(signal: string): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;

    log.info({ signal }, 'Received shutdown signal — shutting down gracefully');

    try {
      await Promise.all([
        stopBot(bot as Bot<Context>),
        stopServer(app as FastifyInstance),
        stopWorker(),
        closeQueue(),
        disconnectDb(),
      ]);
      stopAppWatcher();
      stopCronRunner();
      stopSysMonitor();
      stopPingRunner();
      stopReminderRunner();
      stopRssRunner();
      stopPriceWatcher();
      stopProcessWatcher();
      stopAppointmentNagger();
      stopBackupRunner();
      stopCalendarSync();
      log.info('Graceful shutdown complete');
    } catch (err) {
      log.error({ err }, 'Error during shutdown');
    } finally {
      process.exit(0);
    }
  }

  process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));

  // Uncaught errors — log but don't crash silently
  process.on('uncaughtException', (err) => {
    log.fatal({ err: err.message }, 'Uncaught exception');
    void gracefulShutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason) => {
    log.error({ reason }, 'Unhandled promise rejection');
  });

  // Start HTTP server
  await startServer(app as FastifyInstance, config);

  // Start bot
  await startBot(bot as Bot<Context>, config);

  // Start Pi app watcher (only meaningful when running on Pi)
  startAppWatcher();

  // Start morning briefing scheduler (8 AM CST daily)
  startMorningBriefing();

  // Start cron job runner (loads from DB)
  await startCronRunner();

  // Start daily digest scheduler (5 PM CST daily)
  startDailyDigest();

  // Start system resource monitor (polls every 60s)
  startSysMonitor();

  // Start HTTP ping/uptime checker
  startPingRunner();

  // Start reminder runner (fires due reminders every 30s)
  startReminderRunner();

  // Start RSS feed checker (every hour)
  startRssRunner();

  // Start price watcher (every 5 min)
  startPriceWatcher();

  // Start process watcher (every 60s)
  startProcessWatcher();

  // Start appointment nagger (9 AM daily)
  startAppointmentNagger();

  // Start backup runner (2 AM daily)
  startBackupRunner();

  // Start calendar sync (no-op stub)
  startCalendarSync();

  log.info('✅ CommandCore is running');

  if (worker) {
    log.info('✅ BullMQ worker running');
  } else {
    log.info('⚠️  Using in-memory queue (no Redis configured)');
  }
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
