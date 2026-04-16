import { type Context } from 'grammy';
import { alertService } from '../../../alerts/service';

export async function handleSendTestAlert(ctx: Context): Promise<void> {
  const alert = await alertService.create({
    severity: 'info',
    title: 'Test Alert',
    message: `Manual test alert triggered via Telegram at ${new Date().toISOString()}`,
    source: 'telegram',
  });

  await ctx.reply(
    `✅ <b>Test alert created</b>\n\n` +
    `ID: <code>${alert.id.slice(0, 8)}</code>\n` +
    `Severity: ${alert.severity}\n` +
    `Title: ${alert.title}`,
    { parse_mode: 'HTML' }
  );
}
