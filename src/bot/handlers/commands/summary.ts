import { type Context } from 'grammy';
import { buildDailySummary } from '../../../digest/scheduler';

export async function handleSummary(ctx: Context): Promise<void> {
  await ctx.replyWithChatAction('typing');

  const summary = await buildDailySummary();

  const now = new Date();
  const timeStr = now.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago',
  });

  await ctx.reply(
    `📊 <b>Daily Digest</b>\n<i>${timeStr}</i>\n\n${summary}`,
    { parse_mode: 'HTML' },
  );
}
