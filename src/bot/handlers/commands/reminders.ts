import { type Context } from 'grammy';
import { createReminder, listReminders, deleteReminder, parseReminderTime } from '../../../reminders/service';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleRemind(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const parts = text.split(/\s+/).slice(1);

  if (parts.length < 2) {
    await ctx.reply(
      '⏰ <b>Set a reminder</b>\n\n' +
      'Usage: <code>/remind &lt;time&gt; &lt;message&gt;</code>\n\n' +
      'Time formats:\n' +
      '• <code>30m</code> — in 30 minutes\n' +
      '• <code>2h</code> — in 2 hours\n' +
      '• <code>1h30m</code> — in 1 hour 30 min\n' +
      '• <code>9am</code> or <code>17:00</code> — at a specific time\n' +
      '• <code>tomorrow 9am</code>\n\n' +
      'Examples:\n' +
      '<code>/remind 30m check the deploy</code>\n' +
      '<code>/remind 9am morning standup</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const timeStr = parts[0];
  const message = parts.slice(1).join(' ');
  const fireAt = parseReminderTime(timeStr);

  if (!fireAt) {
    await ctx.reply(
      `❌ Couldn't parse time: <code>${timeStr}</code>\n\nTry: <code>30m</code>, <code>2h</code>, <code>9am</code>, <code>tomorrow 5pm</code>`,
      { parse_mode: 'HTML' },
    );
    return;
  }

  const reminder = await createReminder(message, fireAt, getCallerId(ctx));
  const when = fireAt.toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });

  await ctx.reply(
    `⏰ <b>Reminder set</b>\n${message}\n\n<i>Fires: ${when}</i>\nID: <code>${reminder.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleReminders(ctx: Context): Promise<void> {
  const reminders = await listReminders(getCallerId(ctx));
  if (reminders.length === 0) {
    await ctx.reply('📭 No pending reminders.\n\nAdd one: <code>/remind 30m check the deploy</code>', { parse_mode: 'HTML' });
    return;
  }

  const lines = [`⏰ <b>Pending Reminders (${reminders.length})</b>\n`];
  for (const r of reminders) {
    const when = r.fireAt.toLocaleString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit',
    });
    lines.push(`• <code>${r.id.slice(0, 8)}</code>  <b>${r.message}</b>\n  <i>${when}</i>`);
  }
  lines.push('\n<i>/delreminder &lt;id&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleDelReminder(ctx: Context): Promise<void> {
  const idPrefix = ctx.message?.text?.split(/\s+/)[1];
  if (!idPrefix) {
    await ctx.reply('Usage: <code>/delreminder &lt;id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }

  // Find by prefix
  const reminders = await listReminders(getCallerId(ctx));
  const match = reminders.find((r) => r.id.startsWith(idPrefix));
  if (!match) {
    await ctx.reply(`❌ Reminder not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' });
    return;
  }

  await deleteReminder(match.id);
  await ctx.reply(`🗑️ Deleted reminder: <i>${match.message}</i>`, { parse_mode: 'HTML' });
}
