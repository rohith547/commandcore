import { type Context, InlineKeyboard } from 'grammy';
import { getPendingTasks } from '../../../tasks/service';
import { makeCall, getCallStatus, isBlandAvailable } from '../../../calls/bland';
import { findPhoneNumber, isPhoneSearchAvailable } from '../../../calls/phoneSearch';
import { prisma } from '../../../db/client';
import { createLogger } from '../../../logger';

const log = createLogger('call-handler');

// Track pending phone number inputs: userId -> taskIndex
const awaitingPhone = new Map<string, number>();
// Track pending confirmations: callbackData -> { taskId, phone }
const pendingConfirm = new Map<string, { taskId: string; title: string; phone: string }>();

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleCall(ctx: Context): Promise<void> {
  const userId = getCallerId(ctx);

  if (!isBlandAvailable()) {
    await ctx.reply(
      '⚠️ <b>Bland.ai not configured</b>\n\n' +
      'Add to Pi .env:\n<code>BLAND_API_KEY=your_key_here</code>\n\n' +
      'Get a key at <a href="https://bland.ai">bland.ai</a>',
      { parse_mode: 'HTML' }
    );
    return;
  }

  const index = parseInt(ctx.match?.toString().trim() ?? '', 10);
  if (isNaN(index) || index < 1) {
    await ctx.reply(
      '❓ Usage: <code>/call 1</code> (task number from /tasks)\n\nAI will find the number and handle the call.',
      { parse_mode: 'HTML' }
    );
    return;
  }

  const tasks = await getPendingTasks(userId);
  const task = tasks[index - 1];
  if (!task) {
    await ctx.reply(`❌ Task #${index} not found. Check /tasks`, { parse_mode: 'HTML' });
    return;
  }

  const fullTask = await prisma.task.findUnique({ where: { id: task.id } });

  // If already has a saved phone number, go straight to confirm
  if (fullTask?.phoneNumber) {
    await askConfirm(ctx, task.id, task.title, fullTask.phoneNumber, `📞 Saved number`);
    return;
  }

  // Try to auto-find the phone number
  await ctx.replyWithChatAction('typing');

  if (isPhoneSearchAvailable()) {
    await ctx.reply(`🔍 Looking up the number for <b>${task.title}</b>...`, { parse_mode: 'HTML' });
    const found = await findPhoneNumber(task.title);

    if (found) {
      // Save discovered phone to task
      await prisma.task.update({ where: { id: task.id }, data: { phoneNumber: found.phone } });
      await askConfirm(
        ctx, task.id, task.title, found.phone,
        `📍 Found: <b>${found.name}</b>\n${found.address}`
      );
      return;
    }
    await ctx.reply(`⚠️ Couldn't find a number automatically. What's the phone number?\n<i>Format: +12145551234</i>`, { parse_mode: 'HTML' });
  } else {
    await ctx.reply(
      `📞 <b>${task.title}</b>\n\nWhat's the phone number?\n<i>Format: +12145551234</i>\n\n` +
      `<i>Tip: Add GOOGLE_PLACES_API_KEY to .env for automatic number lookup</i>`,
      { parse_mode: 'HTML' }
    );
  }

  awaitingPhone.set(userId, index);
}

async function askConfirm(
  ctx: Context, taskId: string, title: string, phone: string, foundLabel: string
): Promise<void> {
  const confirmKey = `confirm_${taskId}`;
  const cancelKey = `cancel_${taskId}`;
  pendingConfirm.set(confirmKey, { taskId, title, phone });

  const keyboard = new InlineKeyboard()
    .text(`✅ Yes, call ${phone}`, confirmKey)
    .text('❌ Cancel', cancelKey);

  await ctx.reply(
    `${foundLabel}\n📞 <b>Phone:</b> ${phone}\n\nShall I call this number for: <i>${title}</i>?`,
    { parse_mode: 'HTML', reply_markup: keyboard }
  );
}

// Handle inline button callbacks for call confirmation
export async function handleCallCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery?.data ?? '';
  await ctx.answerCallbackQuery();

  if (data.startsWith('cancel_')) {
    pendingConfirm.delete(`confirm_${data.replace('cancel_', '')}`);
    await ctx.editMessageText('❌ Call cancelled.');
    return;
  }

  if (data.startsWith('confirm_')) {
    const pending = pendingConfirm.get(data);
    if (!pending) {
      await ctx.editMessageText('⚠️ Session expired. Try /call again.');
      return;
    }
    pendingConfirm.delete(data);
    await ctx.editMessageText(`📞 Calling <b>${pending.phone}</b>...\nAI is handling this. I'll update you when done!`, { parse_mode: 'HTML' });
    await initiateCall(ctx, pending.taskId, pending.title, pending.phone);
  }
}

// Called from naturalLanguage handler when user is providing a phone number
export async function handlePhoneNumberInput(ctx: Context): Promise<boolean> {
  const userId = getCallerId(ctx);
  const pendingIndex = awaitingPhone.get(userId);
  if (pendingIndex === undefined) return false;

  const text = ctx.message?.text?.trim() ?? '';
  const phoneMatch = text.match(/\+?[\d\s\-().]{7,}/);
  if (!phoneMatch) return false;

  const phoneNumber = phoneMatch[0].replace(/[\s\-().]/g, '');
  const normalised = phoneNumber.startsWith('+') ? phoneNumber : `+1${phoneNumber}`;

  awaitingPhone.delete(userId);

  const tasks = await getPendingTasks(userId);
  const task = tasks[pendingIndex - 1];
  if (!task) return false;

  await prisma.task.update({ where: { id: task.id }, data: { phoneNumber: normalised } });
  await askConfirm(ctx, task.id, task.title, normalised, `📞 Got it`);
  return true;
}

async function initiateCall(ctx: Context, taskId: string, title: string, phoneNumber: string): Promise<void> {
  try {
    const callScript = buildCallScript(title);
    const result = await makeCall({ phoneNumber, task: callScript.task, firstSentence: callScript.firstSentence });

    await prisma.task.update({ where: { id: taskId }, data: { callId: result.callId } });

    await ctx.reply(
      `✅ <b>Call started!</b>\nCall ID: <code>${result.callId}</code>\n\n` +
      `Use /callstatus <code>${result.callId}</code> to get the transcript.\n<i>Usually takes 2-5 minutes.</i>`,
      { parse_mode: 'HTML' }
    );

    setTimeout(() => void pollCallResult(ctx, result.callId, taskId), 3 * 60 * 1000);
  } catch (err) {
    log.error({ err }, 'Call initiation failed');
    const msg = err instanceof Error ? err.message : String(err);
    await ctx.reply(`❌ Call failed: ${msg}`, { parse_mode: 'HTML' });
  }
}

async function pollCallResult(ctx: Context, callId: string, taskId: string): Promise<void> {
  try {
    const result = await getCallStatus(callId);
    if (result.status === 'completed' || result.status === 'failed') {
      const lines = [result.status === 'completed' ? '✅ <b>Call completed!</b>' : '❌ <b>Call failed</b>'];
      if (result.durationSeconds) lines.push(`⏱️ Duration: ${result.durationSeconds}s`);
      if (result.summary) lines.push(`\n📋 <b>Summary:</b>\n${result.summary}`);
      else if (result.transcript) lines.push(`\n💬 <b>Transcript:</b>\n${result.transcript}`);

      await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });

      if (result.status === 'completed') {
        await prisma.task.update({ where: { id: taskId }, data: { status: 'done', completedAt: new Date() } });
        await ctx.reply(`✅ Task marked as done automatically.`);
      }
    } else {
      setTimeout(() => void pollCallResult(ctx, callId, taskId), 2 * 60 * 1000);
    }
  } catch (err) {
    log.error({ err, callId }, 'Failed to poll call status');
  }
}

export async function handleCallStatus(ctx: Context): Promise<void> {
  const callId = ctx.match?.toString().trim();
  if (!callId) {
    await ctx.reply('❓ Usage: <code>/callstatus &lt;call_id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  try {
    await ctx.replyWithChatAction('typing');
    const result = await getCallStatus(callId);
    const lines = [
      `📞 <b>Call ${result.callId.slice(-8)}</b>`,
      `Status: <b>${result.status}</b>`,
    ];
    if (result.durationSeconds) lines.push(`Duration: ${result.durationSeconds}s`);
    if (result.summary) lines.push(`\n📋 <b>Summary:</b>\n${result.summary}`);
    else if (result.transcript) lines.push(`\n💬 <b>Transcript:</b>\n${result.transcript}`);
    else lines.push('\n<i>No transcript yet — may still be in progress.</i>');
    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (err) {
    await ctx.reply(`❌ ${err instanceof Error ? err.message : String(err)}`, { parse_mode: 'HTML' });
  }
}

function buildCallScript(title: string): { task: string; firstSentence: string } {
  const lower = title.toLowerCase();
  if (lower.includes('doctor') || lower.includes('appointment') || lower.includes('dentist') || lower.includes('clinic')) {
    return {
      task: `You are calling to schedule a medical appointment for Rohith.
1. Ask for the earliest available appointment
2. Provide the patient name as "Rohith" if asked
3. Confirm the date, time, and location
4. Ask if there's anything to bring
5. Thank them and end the call politely.
Do not provide insurance details — say "I'll need to check on that".`,
      firstSentence: `Hi, I'm calling to schedule an appointment for Rohith, please.`,
    };
  }
  return {
    task: `You are calling to handle this task: "${title}". Be professional and conversational. Get the information needed, confirm key details, and end the call politely.`,
    firstSentence: `Hi, I'm calling regarding ${title}.`,
  };
}
