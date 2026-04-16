import { type Context } from 'grammy';
import { InputFile } from 'grammy';
import { readdir, readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';
import { escapeHtml } from '../../../utils/format';

const HOME = process.env.HOME ?? '/home/pi';

function safePath(input: string): string {
  const p = input.startsWith('/') ? input : join(HOME, input);
  const resolved = resolve(p);
  return resolved;
}

export async function handleLs(ctx: Context): Promise<void> {
  const pathArg = ctx.message?.text?.split(/\s+/)[1] ?? HOME;
  const dir = safePath(pathArg);

  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const lines = [`📁 <b>${escapeHtml(dir)}</b>\n`];
    for (const entry of entries.slice(0, 40)) {
      const icon = entry.isDirectory() ? '📂' : '📄';
      lines.push(`${icon} ${escapeHtml(entry.name)}`);
    }
    if (entries.length > 40) lines.push(`\n<i>…and ${entries.length - 40} more</i>`);
    lines.push('\n<i>/getfile &lt;path&gt; to download</i>');
    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    await ctx.reply(`❌ ${escapeHtml(e.message)}`, { parse_mode: 'HTML' });
  }
}

export async function handleGetFile(ctx: Context): Promise<void> {
  const pathArg = ctx.message?.text?.split(/\s+/)[1];
  if (!pathArg) {
    await ctx.reply('Usage: <code>/getfile &lt;path&gt;</code>', { parse_mode: 'HTML' });
    return;
  }

  const filePath = safePath(pathArg);

  try {
    const info = await stat(filePath);
    const maxBytes = 20 * 1024 * 1024; // 20MB Telegram limit
    if (info.size > maxBytes) {
      await ctx.reply(`❌ File too large (${(info.size / 1024 / 1024).toFixed(1)}MB). Max: 20MB`, { parse_mode: 'HTML' });
      return;
    }
    await ctx.replyWithChatAction('upload_document');
    const buffer = await readFile(filePath);
    await ctx.replyWithDocument(new InputFile(buffer, filePath.split('/').pop() ?? 'file'), { caption: filePath.split('/').pop() });
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    await ctx.reply(`❌ ${escapeHtml(e.message)}`, { parse_mode: 'HTML' });
  }
}

export async function handleLogTail(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const pathArg = parts[0];
  const lines = parseInt(parts[1] ?? '20', 10);

  if (!pathArg) {
    await ctx.reply('Usage: <code>/logtail &lt;file&gt; [lines]</code>\nExample: <code>/logtail /var/log/syslog 30</code>', { parse_mode: 'HTML' });
    return;
  }

  const filePath = safePath(pathArg);
  const n = isNaN(lines) || lines < 1 ? 20 : Math.min(lines, 100);

  try {
    const content = await readFile(filePath, 'utf8');
    const tail = content.split('\n').slice(-n).join('\n');
    const truncated = tail.slice(-3000); // Telegram 4096 char limit
    await ctx.reply(`📜 <b>${escapeHtml(filePath.split('/').pop() ?? '')}</b> (last ${n} lines)\n<pre>${escapeHtml(truncated)}</pre>`, { parse_mode: 'HTML' });
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    await ctx.reply(`❌ ${escapeHtml(e.message)}`, { parse_mode: 'HTML' });
  }
}
