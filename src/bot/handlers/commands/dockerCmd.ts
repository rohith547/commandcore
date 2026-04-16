import { type Context } from 'grammy';
import { exec } from 'child_process';
import { promisify } from 'util';
import { escapeHtml } from '../../../utils/format';

const execAsync = promisify(exec);

async function dockerExec(args: string): Promise<{ stdout: string; stderr: string; ok: boolean }> {
  try {
    const { stdout, stderr } = await execAsync(`docker ${args}`, { timeout: 15000 });
    return { stdout: stdout.trim(), stderr: stderr.trim(), ok: true };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return { stdout: e.stdout?.trim() ?? '', stderr: e.stderr?.trim() ?? e.message ?? 'Unknown error', ok: false };
  }
}

export async function handleContainers(ctx: Context): Promise<void> {
  await ctx.replyWithChatAction('typing');
  const { stdout, stderr, ok } = await dockerExec('ps -a --format "table {{.Names}}\\t{{.Status}}\\t{{.Image}}"');

  if (!ok || !stdout) {
    await ctx.reply(`🐳 Docker unavailable\n<code>${escapeHtml(stderr || 'docker not found')}</code>`, { parse_mode: 'HTML' });
    return;
  }

  const lines = stdout.split('\n');
  const header = lines[0];
  const containers = lines.slice(1);
  const formatted = containers.map((line) => {
    const isUp = line.toLowerCase().includes('up');
    return `${isUp ? '🟢' : '🔴'} ${escapeHtml(line)}`;
  });

  await ctx.reply(
    `🐳 <b>Docker Containers</b>\n<pre>${escapeHtml(header)}\n${formatted.join('\n')}</pre>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleDStart(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) { await ctx.reply('Usage: <code>/dstart &lt;container&gt;</code>', { parse_mode: 'HTML' }); return; }
  await ctx.replyWithChatAction('typing');
  const { ok, stderr } = await dockerExec(`start ${name}`);
  await ctx.reply(ok ? `🟢 Started: <b>${escapeHtml(name)}</b>` : `❌ ${escapeHtml(stderr)}`, { parse_mode: 'HTML' });
}

export async function handleDStop(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) { await ctx.reply('Usage: <code>/dstop &lt;container&gt;</code>', { parse_mode: 'HTML' }); return; }
  await ctx.replyWithChatAction('typing');
  const { ok, stderr } = await dockerExec(`stop ${name}`);
  await ctx.reply(ok ? `🔴 Stopped: <b>${escapeHtml(name)}</b>` : `❌ ${escapeHtml(stderr)}`, { parse_mode: 'HTML' });
}

export async function handleDLogs(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const name = parts[0];
  const lines = parseInt(parts[1] ?? '20', 10);
  if (!name) { await ctx.reply('Usage: <code>/dlogs &lt;container&gt; [lines]</code>', { parse_mode: 'HTML' }); return; }
  await ctx.replyWithChatAction('typing');
  const n = isNaN(lines) ? 20 : Math.min(lines, 100);
  const { stdout, stderr, ok } = await dockerExec(`logs --tail=${n} ${name}`);
  const output = escapeHtml((stdout || stderr).slice(-3000));
  await ctx.reply(`🐳 <b>${escapeHtml(name)}</b> (last ${n} lines)\n<pre>${output}</pre>`, { parse_mode: 'HTML' });
}
