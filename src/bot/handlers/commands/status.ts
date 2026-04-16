import { type Context } from 'grammy';
import { healthChecker } from '../../../health/checker';
import { jobService } from '../../../jobs/service';
import { alertService } from '../../../alerts/service';
import { formatDuration, formatJobLine } from '../../../utils/format';

export async function handleStatus(ctx: Context): Promise<void> {
  const [health, recentJobs, unreadAlerts] = await Promise.all([
    healthChecker.check(),
    jobService.listJobs({ limit: 5 }),
    alertService.getUnread(),
  ]);

  const statusEmoji = health.status === 'healthy' ? '✅' : health.status === 'degraded' ? '⚠️' : '❌';

  const jobLines = recentJobs.length > 0
    ? recentJobs.map((j) => `  ${formatJobLine(j)}`).join('\n')
    : '  No recent jobs';

  const alertSummary = unreadAlerts.length > 0
    ? `⚠️ ${unreadAlerts.length} unread alert(s)`
    : '✅ No unread alerts';

  const message =
    `<b>⚡ CommandCore Status</b>\n\n` +
    `${statusEmoji} System: <b>${health.status}</b>\n` +
    `⏱ Uptime: ${formatDuration(health.uptime * 1000)}\n` +
    `🔔 Alerts: ${alertSummary}\n\n` +
    `<b>Recent Jobs:</b>\n${jobLines}`;

  await ctx.reply(message, { parse_mode: 'HTML' });
}
