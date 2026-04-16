import { type Context } from 'grammy';
import { collectSysStats, formatSysStats } from '../../../sysmon/service';

export async function handleSysmon(ctx: Context): Promise<void> {
  await ctx.replyWithChatAction('typing');
  try {
    const stats = await collectSysStats();
    const msg = formatSysStats(stats);
    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    await ctx.reply(`❌ Failed to collect system stats: ${error.message}`);
  }
}
