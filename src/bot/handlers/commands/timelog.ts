import { type Context } from 'grammy';
import { startTimer, stopTimer, getActiveTimer, listTimeEntries, formatDuration } from '../../../timelog/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleWork(ctx: Context): Promise<void> {
  const project = ctx.message?.text?.split(/\s+/).slice(1).join(' ').trim();
  if (!project) {
    await ctx.reply('⏱️ Usage: <code>/work &lt;project name&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const entry = await startTimer(project, userId(ctx));
  await ctx.reply(`⏱️ <b>Timer started</b>\nProject: <b>${project}</b>\nStarted at: ${entry.startedAt.toLocaleTimeString()}`, { parse_mode: 'HTML' });
}

export async function handleStopWork(ctx: Context): Promise<void> {
  const entry = await stopTimer(userId(ctx));
  if (!entry) {
    await ctx.reply('⏱️ No active timer. Start one with <code>/work &lt;project&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const dur = entry.durationMs ? formatDuration(entry.durationMs) : '?';
  await ctx.reply(`✅ <b>Timer stopped</b>\nProject: <b>${entry.project}</b>\nDuration: <b>${dur}</b>`, { parse_mode: 'HTML' });
}

export async function handleTimelog(ctx: Context): Promise<void> {
  const uid = userId(ctx);
  const active = await getActiveTimer(uid);
  const entries = await listTimeEntries(uid);

  const lines: string[] = ['⏱️ <b>Time Log</b>\n'];

  if (active) {
    const elapsed = formatDuration(Date.now() - active.startedAt.getTime());
    lines.push(`🟢 <b>ACTIVE: ${active.project}</b>  (${elapsed} elapsed)\n`);
  }

  if (entries.length === 0 && !active) {
    await ctx.reply('📭 No time entries yet. Start one with <code>/work coding</code>', { parse_mode: 'HTML' });
    return;
  }

  for (const e of entries) {
    const dur = e.durationMs ? formatDuration(e.durationMs) : '?';
    lines.push(`• <b>${e.project}</b>  ${dur}  <i>${e.startedAt.toLocaleDateString()}</i>`);
  }

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
