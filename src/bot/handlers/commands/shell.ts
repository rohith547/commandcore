import { type Context } from 'grammy';
import { listCommands, registerCommand, removeCommand, runCommand } from '../../../shell/service';
import { escapeHtml } from '../../../utils/format';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleCmds(ctx: Context): Promise<void> {
  const cmds = await listCommands();
  if (cmds.length === 0) {
    await ctx.reply(
      '📭 No commands registered yet.\n\nRegister one:\n<code>/addcmd diskfree "df -h /"</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`🔧 <b>Safe Commands (${cmds.length})</b>\n`];
  for (const c of cmds) {
    lines.push(`• <b>${c.name}</b>  <code>${c.command}</code>${c.description ? `\n  <i>${escapeHtml(c.description)}</i>` : ''}`);
  }
  lines.push('\n<i>/runcmd &lt;name&gt; · /delcmd &lt;name&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleAddCmd(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  // /addcmd <name> "<command>" [description]
  const match = text.match(/^\/addcmd\s+(\S+)\s+"([^"]+)"(.*)$/);
  if (!match) {
    await ctx.reply(
      '🔧 <b>Register a safe command</b>\n\n' +
      'Usage: <code>/addcmd &lt;name&gt; "&lt;shell command&gt;" [description]</code>\n\n' +
      'Examples:\n' +
      '<code>/addcmd diskfree "df -h /"</code>\n' +
      '<code>/addcmd meminfo "free -h" Show memory usage</code>\n' +
      '<code>/addcmd ping "ping -c 3" Ping a host</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const [, name, command, descStr] = match;
  const description = descStr.trim() || undefined;
  const cmd = await registerCommand(name, command, description, getCallerId(ctx));

  await ctx.reply(
    `✅ Command registered: <b>${cmd.name}</b>\n<code>${cmd.command}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleDelCmd(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) {
    await ctx.reply('Usage: <code>/delcmd &lt;name&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const ok = await removeCommand(name);
  await ctx.reply(ok ? `🗑️ Removed: <b>${name}</b>` : `❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' });
}

export async function handleRunCmd(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const name = parts[0];
  const extraArgs = parts.slice(1);

  if (!name) {
    await ctx.reply('Usage: <code>/runcmd &lt;name&gt; [args...]</code>', { parse_mode: 'HTML' });
    return;
  }

  await ctx.replyWithChatAction('typing');
  const result = await runCommand(name, extraArgs);

  const icon = result.success ? '✅' : '❌';
  const output = escapeHtml(result.output);
  await ctx.reply(
    `${icon} <b>${name}</b>  <i>${result.durationMs}ms</i>\n<pre>${output}</pre>`,
    { parse_mode: 'HTML' },
  );
}
