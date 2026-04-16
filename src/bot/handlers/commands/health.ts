import { type Context } from 'grammy';
import { healthChecker } from '../../../health/checker';
import { formatDuration } from '../../../utils/format';

export async function handleHealth(ctx: Context): Promise<void> {
  await ctx.reply('🔍 Checking system health...', { parse_mode: 'HTML' });

  const health = await healthChecker.check();

  const statusEmoji = health.status === 'healthy' ? '✅' : health.status === 'degraded' ? '⚠️' : '❌';

  const checkLines = health.checks
    .map((c) => {
      const icon = c.status === 'ok' ? '✅' : '❌';
      return `  ${icon} ${c.name}${c.message ? ` — ${c.message}` : ''}`;
    })
    .join('\n');

  const message =
    `${statusEmoji} <b>System Health: ${health.status.toUpperCase()}</b>\n\n` +
    `<b>Uptime:</b> ${formatDuration(health.uptime * 1000)}\n` +
    `<b>Version:</b> ${health.version}\n` +
    `<b>Environment:</b> ${health.environment}\n\n` +
    `<b>Checks:</b>\n${checkLines}`;

  await ctx.reply(message, { parse_mode: 'HTML' });
}
