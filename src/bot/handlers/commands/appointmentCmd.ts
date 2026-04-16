import { type Context } from 'grammy';
import { addAppointment, listAppointments, completeAppointment, deleteAppointment } from '../../../appointments/service';
import { escapeHtml } from '../../../utils/format';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleAppointment(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const title = text.split(/\s+/).slice(1).join(' ').trim();
  if (!title) {
    await ctx.reply(
      '📅 <b>Add a pending appointment</b>\n\n' +
      'Usage: <code>/appointment &lt;description&gt;</code>\n\n' +
      'Examples:\n' +
      '<code>/appointment call dentist to reschedule</code>\n' +
      '<code>/appointment email Dr Smith about follow-up</code>\n' +
      '<code>/appointment schedule haircut</code>\n\n' +
      '<i>⚠️ You will be nagged every morning at 9am until you mark it done</i>',
      { parse_mode: 'HTML' },
    );
    return;
  }
  const appt = await addAppointment(title, userId(ctx));
  await ctx.reply(
    `📅 <b>Appointment added</b>\n${escapeHtml(title)}\n\n<i>⏰ I'll remind you every morning until done\n/doneapp ${appt.id.slice(0, 6)} when finished</i>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleAppointments(ctx: Context): Promise<void> {
  const appts = await listAppointments(userId(ctx));
  if (appts.length === 0) {
    await ctx.reply('✅ No pending appointments!\n\n<code>/appointment call dentist</code> to add one', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📅 <b>Pending Appointments (${appts.length})</b>\n`];
  for (const a of appts) {
    const days = Math.floor((Date.now() - a.createdAt.getTime()) / 86400000);
    const age = days > 0 ? ` · <i>${days}d overdue</i>` : '';
    const nags = a.nagCount > 0 ? ` · nagged ${a.nagCount}x` : '';
    lines.push(`• <code>${a.id.slice(0, 6)}</code> ${escapeHtml(a.title)}${age}${nags}`);
  }
  lines.push('\n<i>/doneapp &lt;id&gt; to mark complete</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleDoneApp(ctx: Context): Promise<void> {
  const idPrefix = ctx.message?.text?.split(/\s+/)[1];
  if (!idPrefix) {
    await ctx.reply('Usage: <code>/doneapp &lt;id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const appt = await completeAppointment(idPrefix, userId(ctx));
  if (!appt) {
    await ctx.reply(`❌ Appointment not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply(`✅ <b>Done!</b>\n<i>${escapeHtml(appt.title)}</i>\n\nNice work 🎉`, { parse_mode: 'HTML' });
}

export async function handleDelApp(ctx: Context): Promise<void> {
  const idPrefix = ctx.message?.text?.split(/\s+/)[1];
  if (!idPrefix) {
    await ctx.reply('Usage: <code>/delapp &lt;id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const ok = await deleteAppointment(idPrefix, userId(ctx));
  await ctx.reply(ok ? '🗑️ Appointment deleted' : `❌ Not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' });
}
