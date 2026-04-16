import { type Context } from 'grammy';
import { createEvent, listEvents, deleteEvent } from '../../../calendar/service';
import { parseEventText } from '../../../calendar/service';
import { formatDateTime } from '../../../utils/dateParser';
import { escapeHtml } from '../../../utils/format';

function userId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleCalendarCommand(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const parts = text.trim().split(/\s+/);
  const sub = parts[1]?.toLowerCase();

  if (!sub || sub === 'list') {
    return listCalendar(ctx);
  }
  if (sub === 'add') {
    const rest = text.replace(/^\/cal\s+add\s*/i, '').trim();
    return addCalendarEvent(ctx, rest);
  }
  if (sub === 'delete' || sub === 'del' || sub === 'remove') {
    const id = parts[2];
    return deleteCalendarEvent(ctx, id);
  }

  await ctx.reply(
    '📅 <b>Calendar</b>\n\n' +
    '<b>Commands:</b>\n' +
    '<code>/cal list</code> — show next 7 days\n' +
    '<code>/cal add "dentist friday 3pm"</code> — add an event\n' +
    '<code>/cal delete &lt;id&gt;</code> — delete an event\n',
    { parse_mode: 'HTML' },
  );
}

async function addCalendarEvent(ctx: Context, text: string): Promise<void> {
  if (!text) {
    await ctx.reply(
      '📅 Usage: <code>/cal add "dentist friday 3pm"</code>\n\n' +
      'Supports natural dates: <i>today, tomorrow, monday, friday 2pm, etc.</i>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const parsed = parseEventText(text);
  if (!parsed) {
    await ctx.reply(
      `❌ Couldn't parse date/time from: <code>${escapeHtml(text)}</code>\n\n` +
      'Try: <code>/cal add "dentist friday 3pm"</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  try {
    const event = await createEvent(parsed.title, parsed.startTime, userId(ctx));
    const syncNote = event.synced ? ' (synced to Google Calendar ✅)' : ' (saved locally)';
    await ctx.reply(
      `📅 <b>Event added</b>${syncNote}\n\n` +
      `<b>${escapeHtml(event.title)}</b>\n` +
      `🕐 ${formatDateTime(event.startTime)}\n` +
      `<code>ID: ${event.id.slice(0, 8)}</code>`,
      { parse_mode: 'HTML' },
    );
  } catch (err) {
    await ctx.reply('❌ Failed to create event. Try again.', { parse_mode: 'HTML' });
  }
}

async function listCalendar(ctx: Context): Promise<void> {
  try {
    const events = await listEvents(userId(ctx), 7);
    if (events.length === 0) {
      await ctx.reply(
        '📅 <b>No upcoming events</b> in the next 7 days.\n\n' +
        '<code>/cal add "dentist friday 3pm"</code> to add one.',
        { parse_mode: 'HTML' },
      );
      return;
    }

    const lines = ['📅 <b>Upcoming Events (next 7 days)</b>\n'];
    for (const e of events) {
      const dateStr = formatDateTime(e.startTime);
      const loc = e.location ? `\n   📍 ${escapeHtml(e.location)}` : '';
      const id = (e.gcalId ?? e.id).slice(0, 8);
      lines.push(`• <b>${escapeHtml(e.title)}</b>\n   🕐 ${dateStr}${loc}\n   <code>${id}</code>`);
    }
    lines.push('\n<i>/cal delete &lt;id&gt; to remove an event</i>');
    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (err) {
    await ctx.reply('❌ Failed to list events.', { parse_mode: 'HTML' });
  }
}

async function deleteCalendarEvent(ctx: Context, id: string): Promise<void> {
  if (!id) {
    await ctx.reply('Usage: <code>/cal delete &lt;id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }

  try {
    const ok = await deleteEvent(id, userId(ctx));
    await ctx.reply(
      ok ? `🗑️ Event <code>${id}</code> deleted.` : `❌ Event not found: <code>${escapeHtml(id)}</code>`,
      { parse_mode: 'HTML' },
    );
  } catch (err) {
    await ctx.reply('❌ Failed to delete event.', { parse_mode: 'HTML' });
  }
}
