import { type Context } from 'grammy';
import { addWatchedProcess, listWatchedProcesses, removeWatchedProcess } from '../../../processwatcher/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleWatchProc(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  // /watchproc <name> "<pattern>" [--restart ["<restart-cmd>"]]
  const match = text.match(/^\/watchproc\s+(\S+)\s+"([^"]+)"(.*)$/);
  if (!match) {
    await ctx.reply(
      '🔍 <b>Watch a process</b>\n\n' +
      'Usage: <code>/watchproc &lt;name&gt; "&lt;pattern&gt;" [--restart]</code>\n\n' +
      'Examples:\n' +
      '<code>/watchproc nginx "nginx: master"</code>\n' +
      '<code>/watchproc myapp "node server.js" --restart</code>\n' +
      '<code>/watchproc worker "worker.js" --restart "pm2 restart worker"</code>\n\n' +
      '<i>--restart will auto-restart the process if it crashes</i>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const [, name, command, flagStr] = match;
  const flags = flagStr.trim();
  const autoRestart = flags.includes('--restart');

  // Optional custom restart command: --restart "pm2 restart myapp"
  const restartCmdMatch = flags.match(/--restart\s+"([^"]+)"/);
  const restartCommand = restartCmdMatch ? restartCmdMatch[1] : undefined;

  const proc = await addWatchedProcess(name, command, userId(ctx), { autoRestart, restartCommand });

  const lines = [`✅ Watching: <b>${proc.name}</b>\n<code>${proc.command}</code>`];
  if (proc.autoRestart) {
    lines.push(`🔄 Auto-restart: <b>ON</b>${proc.restartCommand ? `\n<code>${proc.restartCommand}</code>` : ' (re-runs original command)'}`);
  } else {
    lines.push(`🔄 Auto-restart: <b>OFF</b>  <i>(add --restart to enable)</i>`);
  }
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleProcs(ctx: Context): Promise<void> {
  const procs = await listWatchedProcesses();
  if (procs.length === 0) {
    await ctx.reply('📭 No watched processes.\n\n<code>/watchproc myapp "node server.js" --restart</code>', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`🔍 <b>Watched Processes (${procs.length})</b>\n`];
  for (const p of procs) {
    const icon = p.enabled ? '✅' : '⏸️';
    const last = p.lastSeen ? `seen ${timeAgo(p.lastSeen)}` : 'never seen';
    const restartInfo = p.autoRestart ? ` · 🔄 auto-restart (${p.restartCount}x)` : '';
    lines.push(`${icon} <b>${p.name}</b>${restartInfo}\n   <code>${p.command}</code>  <i>${last}</i>`);
  }
  lines.push('\n<i>/delproc &lt;name&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleDelProc(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) { await ctx.reply('Usage: <code>/delproc &lt;name&gt;</code>', { parse_mode: 'HTML' }); return; }
  const ok = await removeWatchedProcess(name);
  await ctx.reply(ok ? `🗑️ Removed: <b>${name}</b>` : `❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' });
}

function timeAgo(date: Date): string {
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}
