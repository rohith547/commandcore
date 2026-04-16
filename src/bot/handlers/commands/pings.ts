import { type Context } from 'grammy';
import { listPings, createPing, deletePing, togglePing } from '../../../pings/service';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

function statusIcon(s: string): string {
  return s === 'up' ? '🟢' : s === 'down' ? '🔴' : '⚪';
}

export async function handlePings(ctx: Context): Promise<void> {
  const pings = await listPings();
  if (pings.length === 0) {
    await ctx.reply(
      '📭 No ping checks yet.\n\nAdd one:\n<code>/addping mysite https://example.com 5</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`🏓 <b>Ping Checks (${pings.length})</b>\n`];
  for (const p of pings) {
    const toggle = p.enabled ? '✅' : '⏸️';
    const status = statusIcon(p.lastStatus);
    const last = p.lastCheckedAt ? `checked ${timeAgo(p.lastCheckedAt)}` : 'never checked';
    const fails = p.consecutiveFails > 0 ? ` · ${p.consecutiveFails} fails` : '';
    lines.push(`${toggle} ${status} <b>${p.name}</b>  every ${p.intervalMinutes}m\n   <code>${p.url}</code>  <i>${last}${fails}</i>`);
  }
  lines.push('\n<i>/toggleping &lt;name&gt; · /delping &lt;name&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleAddPing(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const [name, url, intervalStr] = parts;
  const interval = parseInt(intervalStr ?? '5', 10);

  if (!name || !url || !url.startsWith('http')) {
    await ctx.reply(
      '🏓 <b>Add a ping check</b>\n\nUsage: <code>/addping &lt;name&gt; &lt;url&gt; [interval-minutes]</code>\n\nExample:\n<code>/addping mysite https://example.com 5</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const intervalMin = isNaN(interval) || interval < 1 ? 5 : Math.min(interval, 1440);
  const ping = await createPing(name, url, intervalMin, getCallerId(ctx));
  await ctx.reply(
    `✅ Ping check added\n<b>${ping.name}</b> → <code>${ping.url}</code>\nChecks every <b>${intervalMin}m</b>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleDelPing(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) {
    await ctx.reply('Usage: <code>/delping &lt;name&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const ok = await deletePing(name);
  await ctx.reply(ok ? `🗑️ Deleted ping check: <b>${name}</b>` : `❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' });
}

export async function handleTogglePing(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) {
    await ctx.reply('Usage: <code>/toggleping &lt;name&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const updated = await togglePing(name);
  if (!updated) {
    await ctx.reply(`❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' });
    return;
  }
  const icon = updated.enabled ? '✅ Enabled' : '⏸️ Paused';
  await ctx.reply(`${icon} ping check: <b>${name}</b>`, { parse_mode: 'HTML' });
}

function timeAgo(date: Date): string {
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}
