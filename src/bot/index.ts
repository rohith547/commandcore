import { Bot, type Context } from 'grammy';
import { type AppConfig } from '../config/schema';
import { createLogger } from '../logger';
import { updateLoggerMiddleware } from './middleware/logger';
import { rateLimiterMiddleware } from './middleware/rateLimiter';
import { authMiddleware } from './middleware/auth';
import { handleStart } from './handlers/commands/start';
import { handleHelp } from './handlers/commands/help';
import { handleHealth } from './handlers/commands/health';
import { handleStatus } from './handlers/commands/status';
import { handleJobs } from './handlers/commands/jobs';
import { handleJob } from './handlers/commands/job';
import { handleRunHealthCheck } from './handlers/commands/runHealthCheck';
import { handleRunAiTask } from './handlers/commands/runAiTask';
import { handleFetchLogs } from './handlers/commands/fetchLogs';
import { handleSendTestAlert } from './handlers/commands/sendTestAlert';
import { handleSettings } from './handlers/commands/settings';
import { handleCancelJob } from './handlers/commands/cancelJob';
import { handleWeather } from './handlers/commands/weather';
import { handleAppStatus } from './handlers/commands/appStatus';
import { handleTask, handleTasks, handleDelTask } from './handlers/commands/tasks';
import { handleCall, handleCallStatus, handleCallCallback, handlePhoneNumberInput } from './handlers/commands/call';
import { handleEmailTask, handleDentistPickCallback, handleEmailConfirmCallback } from './handlers/commands/emailTask';
import { handleCrons, handleAddCron, handleDelCron, handleToggleCron } from './handlers/commands/cron';
import { handleRules, handleAddRule, handleDelRule, handleToggleRule } from './handlers/commands/rules';
import { handleSummary } from './handlers/commands/summary';
import { handleWebhooks } from './handlers/commands/webhooks';
import {
  handleRestart, handleDeploy, handleCleanup, handleSendFile,
  handleDeadJobs, handleRetryJob,
} from './handlers/commands/actions';
import { handleSysmon } from './handlers/commands/sysmon';
import { handlePings, handleAddPing, handleDelPing, handleTogglePing } from './handlers/commands/pings';
import { handleRemind, handleReminders, handleDelReminder } from './handlers/commands/reminders';
import { handleCmds, handleAddCmd, handleDelCmd, handleRunCmd } from './handlers/commands/shell';
import { handleNote, handleNotes, handleDelNote } from './handlers/commands/notes';
import { handleTodoCommand, handleTodosCommand, handleDoneCommand } from './handlers/commands/todoCmd';
import { handleWork, handleStopWork, handleTimelog } from './handlers/commands/timelog';
import { handleSpend, handleBudget } from './handlers/commands/expenses';
import { handleVault } from './handlers/commands/vault';
import { handleClip } from './handlers/commands/clipboardCmd';
import { handleLs, handleGetFile, handleLogTail } from './handlers/commands/filesCmd';
import { handleContainers, handleDStart, handleDStop, handleDLogs } from './handlers/commands/dockerCmd';
import { handleScan } from './handlers/commands/networkCmd';
import { handleFeeds, handleAddFeed, handleDelFeed, handleToggleFeed } from './handlers/commands/rssCmd';
import { handleWatch, handleWatchlist, handleUnwatch } from './handlers/commands/pricesCmd';
import { handleWatchProc, handleProcs, handleDelProc } from './handlers/commands/procwatchCmd';
import { handleEmailAuth, handleEmailToken } from './handlers/commands/emailAuth';
import { handleEmailCommand, handleEmailCallback, handleDrafts, handleInbox, handleEmailRead, handleEmailReply, handleEmailReplyCallback } from './handlers/commands/emailCmd';
import { handleContact } from './handlers/commands/contactsCmd';
import { handleAppointment, handleAppointments, handleDoneApp, handleDelApp } from './handlers/commands/appointmentCmd';
import { handleCalendarCommand } from './handlers/commands/calendarCmd';
import { handleBackupCommand, handleBackupsCommand } from './handlers/commands/backupCmd';
import { handlePiStatusCommand } from './handlers/commands/systemCmd';
import { handleVoice } from './handlers/voice';
import { handleNaturalLanguage } from './handlers/naturalLanguage';
import { notificationSender } from '../notifications/sender';

const log = createLogger('bot');

export function createBot(config: AppConfig): Bot<Context> {
  const bot = new Bot<Context>(config.TELEGRAM_BOT_TOKEN);

  // Middleware chain: logger -> rate limiter -> auth
  bot.use(updateLoggerMiddleware);
  bot.use(rateLimiterMiddleware);
  bot.use(authMiddleware);

  // Commands
  bot.command('start', handleStart);
  bot.command('help', handleHelp);
  bot.command('health', handleHealth);
  bot.command('status', handleStatus);
  bot.command('jobs', handleJobs);
  bot.command('job', handleJob);
  bot.command('run_health_check', handleRunHealthCheck);
  bot.command('run_ai_task', handleRunAiTask);
  bot.command('fetch_logs', handleFetchLogs);
  bot.command('send_test_alert', handleSendTestAlert);
  bot.command('settings', handleSettings);
  bot.command('cancel_job', handleCancelJob);
  bot.command('weather', handleWeather);
  bot.command('appstatus', handleAppStatus);
  bot.command('task', handleTask);
  bot.command('tasks', handleTasks);
  bot.command('done', handleDoneCommand);
  bot.command('deltask', handleDelTask);
  bot.command('call', handleCall);
  bot.command('callstatus', handleCallStatus);
  bot.command('emaildentist', handleEmailTask);
  bot.command('crons', handleCrons);
  bot.command('addcron', handleAddCron);
  bot.command('delcron', handleDelCron);
  bot.command('togglecron', handleToggleCron);
  bot.command('rules', handleRules);
  bot.command('addrule', handleAddRule);
  bot.command('delrule', handleDelRule);
  bot.command('togglerule', handleToggleRule);
  bot.command('summary', handleSummary);
  bot.command('webhooks', handleWebhooks);
  bot.command('restart', handleRestart);
  bot.command('deploy', handleDeploy);
  bot.command('cleanup', handleCleanup);
  bot.command('sendfile', handleSendFile);
  bot.command('deadjobs', handleDeadJobs);
  bot.command('retry_job', handleRetryJob);
  bot.command('sysmon', handleSysmon);
  bot.command('pings', handlePings);
  bot.command('addping', handleAddPing);
  bot.command('delping', handleDelPing);
  bot.command('toggleping', handleTogglePing);
  bot.command('remind', handleRemind);
  bot.command('reminders', handleReminders);
  bot.command('delreminder', handleDelReminder);
  bot.command('cmds', handleCmds);
  bot.command('addcmd', handleAddCmd);
  bot.command('delcmd', handleDelCmd);
  bot.command('runcmd', handleRunCmd);

  bot.command('note', handleNote);
  bot.command('notes', handleNotes);
  bot.command('delnote', handleDelNote);
  bot.command('todo', handleTodoCommand);
  bot.command('todos', handleTodosCommand);
  bot.command('work', handleWork);
  bot.command('stopwork', handleStopWork);
  bot.command('timelog', handleTimelog);
  bot.command('spend', handleSpend);
  bot.command('budget', handleBudget);
  bot.command('vault', handleVault);
  bot.command('clip', handleClip);
  bot.command('ls', handleLs);
  bot.command('getfile', handleGetFile);
  bot.command('logtail', handleLogTail);
  bot.command('containers', handleContainers);
  bot.command('dstart', handleDStart);
  bot.command('dstop', handleDStop);
  bot.command('dlogs', handleDLogs);
  bot.command('scan', handleScan);
  bot.command('feeds', handleFeeds);
  bot.command('addfeed', handleAddFeed);
  bot.command('delfeed', handleDelFeed);
  bot.command('togglefeed', handleToggleFeed);
  bot.command('watch', handleWatch);
  bot.command('watchlist', handleWatchlist);
  bot.command('unwatch', handleUnwatch);
  bot.command('watchproc', handleWatchProc);
  bot.command('procs', handleProcs);
  bot.command('delproc', handleDelProc);
  bot.command('emailauth', handleEmailAuth);
  bot.command('emailtoken', handleEmailToken);
  bot.command('email', handleEmailCommand);
  bot.command('drafts', handleDrafts);
  bot.command('inbox', handleInbox);
  bot.command('emailread', handleEmailRead);
  bot.command('emailreply', handleEmailReply);
  bot.command('contact', handleContact);
  bot.command('appointment', handleAppointment);
  bot.command('appointments', handleAppointments);
  bot.command('doneapp', handleDoneApp);
  bot.command('delapp', handleDelApp);
  bot.command('cal', handleCalendarCommand);
  bot.command('backup', handleBackupCommand);
  bot.command('backups', handleBackupsCommand);
  bot.command('pistatus', handlePiStatusCommand);

  // Inline button callbacks
  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery?.data ?? '';
    if (data.startsWith('confirm_') || data.startsWith('cancel_')) return handleCallCallback(ctx);
    if (data.startsWith('dentist_pick_')) return handleDentistPickCallback(ctx);
    if (data.startsWith('email_confirm_') || data.startsWith('email_cancel_')) return handleEmailConfirmCallback(ctx);
    if (data.startsWith('email_send_') || data.startsWith('email_discard_')) return handleEmailCallback(ctx);
    if (data.startsWith('email_reply_')) return handleEmailReplyCallback(ctx);
  });

  // Natural language fallback for text messages
  bot.on('message:text', handleNaturalLanguage);

  // Voice messages → transcribe → route as NL command
  bot.on('message:voice', handleVoice);

  // Global error handler — log but don't crash
  bot.catch((err) => {
    const ctx = err.ctx;
    log.error(
      {
        err: err.error instanceof Error ? err.error.message : String(err.error),
        updateType: (ctx as Context & { updateType?: string }).updateType,
        userId: ctx.from?.id,
      },
      'Unhandled bot error'
    );
  });

  // Connect notification sender to this bot instance
  notificationSender.setBot(bot);

  log.info('Bot created and configured');
  return bot;
}

export async function startBot(bot: Bot<Context>, config: AppConfig): Promise<void> {
  if (config.WEBHOOK_DOMAIN) {
    const webhookPath = '/webhook';
    const secretToken = config.WEBHOOK_SECRET;
    log.info({ domain: config.WEBHOOK_DOMAIN }, 'Starting bot in webhook mode');
    await bot.api.setWebhook(`${config.WEBHOOK_DOMAIN}${webhookPath}`, {
      secret_token: secretToken,
    });
  } else {
    log.info('Starting bot in long-polling mode');
    void bot.start({
      onStart: (info) => log.info({ username: info.username }, 'Bot started'),
    });
  }
}

export async function stopBot(bot: Bot<Context>): Promise<void> {
  await bot.stop();
  log.info('Bot stopped');
}
