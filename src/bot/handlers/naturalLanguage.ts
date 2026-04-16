import { type Context } from 'grammy';
import { commandParser } from '../../commands/parser';
import { handleRunHealthCheck } from './commands/runHealthCheck';
import { handleJobs } from './commands/jobs';
import { handleFetchLogs } from './commands/fetchLogs';
import { handleSendTestAlert } from './commands/sendTestAlert';
import { handleStatus } from './commands/status';
import { handleHelp } from './commands/help';
import { handlePhoneNumberInput } from './commands/call';
import { handleSummary } from './commands/summary';
import { handleCrons } from './commands/cron';
import { handleRules } from './commands/rules';
import { handleWebhooks } from './commands/webhooks';
import { handleRestart, handleDeploy, handleCleanup, handleDeadJobs } from './commands/actions';
import { handleSysmon } from './commands/sysmon';
import { handlePings } from './commands/pings';
import { handleReminders } from './commands/reminders';
import { handleCmds } from './commands/shell';
import { handleNotes } from './commands/notes';
import { handleTodoCommand, handleTodosCommand } from './commands/todoCmd';
import { handleTimelog } from './commands/timelog';
import { handleBudget } from './commands/expenses';
import { handleContainers } from './commands/dockerCmd';
import { handleScan } from './commands/networkCmd';
import { handleFeeds } from './commands/rssCmd';
import { handleWatchlist } from './commands/pricesCmd';
import { handleProcs } from './commands/procwatchCmd';
import { handleInbox } from './commands/emailCmd';
import { handleAppointments } from './commands/appointmentCmd';
import { handleDrafts } from './commands/emailCmd';
import { handleContact } from './commands/contactsCmd';
import { handleCalendarCommand } from './commands/calendarCmd';
import { looksLikeMath, calculate } from '../../calculator/service';
import { getAIProvider } from '../../ai/provider';
import { addMessage, getHistory } from '../../ai/conversationContext';
import { createLogger } from '../../logger';

const log = createLogger('natural-language');

const SYSTEM_PROMPT = `You are CommandCore, a personal AI assistant and command center running on the user's Raspberry Pi.
You help with productivity, answer questions, give advice, and can explain what the bot can do.
Keep replies concise and friendly — this is a Telegram chat. Use plain text only (no markdown, no asterisks).
If the user asks about bot commands, mention /help. If you don't know something, say so honestly.`;

export async function handleNaturalLanguage(ctx: Context): Promise<void> {
  const text = ctx.message?.text;
  if (!text) return;

  // Check if user is replying with a phone number for /call
  const handledAsPhone = await handlePhoneNumberInput(ctx);
  if (handledAsPhone) return;

  // Calculator shortcut
  if (looksLikeMath(text)) {
    const result = calculate(text);
    if (result.result !== null) {
      await ctx.reply(`🧮 <code>${result.expression}</code> = <b>${result.formatted}</b>`, { parse_mode: 'HTML' });
      return;
    }
  }

  const parsed = commandParser.parseNaturalLanguage(text);
  if (parsed) {
    // Route to the appropriate handler based on natural language match
    switch (parsed.command) {
      case '/run_health_check':
        return handleRunHealthCheck(ctx);
      case '/jobs':
        (ctx as Context & { match?: string }).match = parsed.args[0] ?? '';
        return handleJobs(ctx);
      case '/fetch_logs':
        return handleFetchLogs(ctx);
      case '/send_test_alert':
        return handleSendTestAlert(ctx);
      case '/status':
        return handleStatus(ctx);
      case '/help':
        return handleHelp(ctx);
      case '/summary':
        return handleSummary(ctx);
      case '/crons':
        return handleCrons(ctx);
      case '/rules':
        return handleRules(ctx);
      case '/webhooks':
        return handleWebhooks(ctx);
      case '/restart':
        return handleRestart(ctx);
      case '/deploy':
        return handleDeploy(ctx);
      case '/cleanup':
        return handleCleanup(ctx);
      case '/deadjobs':
        return handleDeadJobs(ctx);
      case '/sysmon':
        return handleSysmon(ctx);
      case '/pings':
        return handlePings(ctx);
      case '/reminders':
        return handleReminders(ctx);
      case '/cmds':
        return handleCmds(ctx);
      case '/notes': return handleNotes(ctx);
      case '/todo': return handleTodoCommand(ctx);
      case '/todos': return handleTodosCommand(ctx);
      case '/timelog': return handleTimelog(ctx);
      case '/budget': return handleBudget(ctx);
      case '/containers': return handleContainers(ctx);
      case '/scan': return handleScan(ctx);
      case '/feeds': return handleFeeds(ctx);
      case '/watchlist': return handleWatchlist(ctx);
      case '/procs': return handleProcs(ctx);
      case '/inbox': return handleInbox(ctx);
      case '/appointments': return handleAppointments(ctx);
      case '/drafts': return handleDrafts(ctx);
      case '/contact': return handleContact(ctx);
      case '/cal': return handleCalendarCommand(ctx);
    }
  }

  // Fallback: send to ChatGPT as AI companion
  const userId = String(ctx.from?.id ?? 'unknown');
  const ai = getAIProvider();

  if (!ai.isAvailable()) {
    await ctx.reply(
      `💬 I didn't recognize that command.\n\nUse /help to see what I can do, or try:\n` +
      `<i>"run health check"</i> · <i>"show failed jobs"</i> · <i>"fetch latest logs"</i>`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  try {
    // Show typing indicator
    await ctx.replyWithChatAction('typing');

    addMessage(userId, 'user', text);
    const history = getHistory(userId);

    // Build prompt with history context
    const conversationText = history
      .slice(0, -1) // exclude the current message we just added
      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n');

    const fullPrompt = conversationText
      ? `${conversationText}\nUser: ${text}`
      : text;

    const result = await ai.complete(fullPrompt, {
      systemPrompt: SYSTEM_PROMPT,
      maxTokens: 512,
      temperature: 0.7,
    });

    addMessage(userId, 'assistant', result.text);
    await ctx.reply(`🤖 ${result.text}`);
  } catch (err) {
    log.error({ err }, 'ChatGPT companion error');
    await ctx.reply('⚠️ AI is unavailable right now. Try /help for bot commands.');
  }
}
