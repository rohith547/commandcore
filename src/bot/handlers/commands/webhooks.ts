import { type Context } from 'grammy';
import { prisma } from '../../../db/client';

export async function handleWebhooks(ctx: Context): Promise<void> {
  const events = await prisma.webhookEvent.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  if (events.length === 0) {
    await ctx.reply(
      '📭 No webhook events yet.\n\nSend events to:\n<code>POST /webhooks/:source</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`🔗 <b>Recent Webhooks (${events.length})</b>\n`];
  for (const ev of events) {
    const ago = Math.round((Date.now() - ev.createdAt.getTime()) / 60000);
    const agoStr = ago < 60 ? `${ago}m ago` : `${Math.round(ago / 60)}h ago`;
    lines.push(`• <b>${ev.source}</b>  <i>${ev.eventType ?? 'unknown'}</i>  ${agoStr}`);
  }

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
