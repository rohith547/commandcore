import { type Context } from 'grammy';
import { runBackup, listBackups } from '../../../backup/service';
import { escapeHtml } from '../../../utils/format';

export async function handleBackupCommand(ctx: Context): Promise<void> {
  await ctx.reply('🗄️ Running backup…', { parse_mode: 'HTML' });

  const result = await runBackup();
  if (!result.success) {
    await ctx.reply(`❌ <b>Backup failed</b>\n<code>${escapeHtml(result.error ?? 'Unknown error')}</code>`, {
      parse_mode: 'HTML',
    });
    return;
  }

  const backups = listBackups();
  const backup = backups.find((b) => b.file === result.file);
  const size = backup ? `  <i>(${backup.size})</i>` : '';

  await ctx.reply(
    `✅ <b>Backup created</b>${size}\n<code>${escapeHtml(result.file ?? '')}</code>\n\n` +
    `<i>Up to 7 backups are kept automatically.\nUse /backups to list all.</i>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleBackupsCommand(ctx: Context): Promise<void> {
  const backups = listBackups();
  if (backups.length === 0) {
    await ctx.reply(
      '🗄️ <b>No backups found</b>\n\nRun <code>/backup</code> to create one.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`🗄️ <b>SQLite Backups (${backups.length})</b>\n`];
  for (const b of backups) {
    lines.push(`• <code>${escapeHtml(b.file)}</code>\n  ${b.size}  ·  ${b.date}`);
  }
  lines.push('\n<i>Daily backups run at 2:00 AM. Max 7 kept.</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
