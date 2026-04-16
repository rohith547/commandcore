import { prisma } from '../db/client';
import { getAIProvider } from '../ai/provider';
import { notificationSender } from '../notifications/sender';
import { getAllowlistService } from '../auth/allowlist';
import { createLogger } from '../logger';

const log = createLogger('digest');

const SUMMARY_HOUR_CST = parseInt(process.env.SUMMARY_HOUR_CST ?? '17', 10); // 5 PM CST
const CST_OFFSET = -6;

function getNextSummaryMs(): number {
  const now = new Date();
  const cstHour = (now.getUTCHours() + 24 + CST_OFFSET) % 24;
  const cstMinutes = now.getUTCMinutes();

  let msUntil: number;
  if (cstHour < SUMMARY_HOUR_CST || (cstHour === SUMMARY_HOUR_CST && cstMinutes === 0)) {
    msUntil = ((SUMMARY_HOUR_CST - cstHour) * 60 - cstMinutes) * 60 * 1000;
  } else {
    msUntil = ((24 - cstHour + SUMMARY_HOUR_CST) * 60 - cstMinutes) * 60 * 1000;
  }
  return msUntil;
}

export async function buildDailySummary(): Promise<string> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [jobs, tasks, alerts] = await Promise.allSettled([
    prisma.job.findMany({ where: { createdAt: { gte: todayStart } } }),
    prisma.task.findMany({ where: { completedAt: { gte: todayStart } } }),
    prisma.alert.findMany({ where: { createdAt: { gte: todayStart } } }),
  ]);

  const jobList = jobs.status === 'fulfilled' ? jobs.value : [];
  const taskList = tasks.status === 'fulfilled' ? tasks.value : [];
  const alertList = alerts.status === 'fulfilled' ? alerts.value : [];

  const succeeded = jobList.filter(j => j.status === 'success').length;
  const failed = jobList.filter(j => j.status === 'failed').length;
  const criticalAlerts = alertList.filter(a => a.severity === 'critical').length;

  const dataText =
    `Today's activity:\n` +
    `- Jobs: ${jobList.length} total (${succeeded} succeeded, ${failed} failed)\n` +
    `- Tasks completed: ${taskList.length}\n` +
    `- Alerts fired: ${alertList.length} (${criticalAlerts} critical)\n` +
    `- Alert titles: ${alertList.map(a => a.title).slice(0, 5).join('; ') || 'none'}\n` +
    `- Completed tasks: ${taskList.map(t => t.title).slice(0, 5).join('; ') || 'none'}`;

  const ai = getAIProvider();
  if (ai.isAvailable()) {
    try {
      const result = await ai.complete(dataText, {
        systemPrompt:
          'You are a concise daily assistant. Summarize the user\'s day in 3-5 bullet points. Be encouraging and highlight wins. Flag any failures or critical issues. Use plain text, no markdown symbols.',
        maxTokens: 300,
        temperature: 0.5,
      });
      return result.text.trim();
    } catch (err) {
      log.warn({ err }, 'AI summary failed, using raw data');
    }
  }

  // Fallback: structured summary without AI
  const lines: string[] = ['📊 Daily Summary'];
  lines.push(`• ${jobList.length} jobs ran — ${succeeded} ✅  ${failed} ❌`);
  lines.push(`• ${taskList.length} task${taskList.length !== 1 ? 's' : ''} completed`);
  lines.push(`• ${alertList.length} alert${alertList.length !== 1 ? 's' : ''} (${criticalAlerts} critical)`);
  if (failed > 0) lines.push(`⚠️ Failed jobs need attention — use /jobs failed`);
  return lines.join('\n');
}

async function sendDailySummary(): Promise<void> {
  const allowlist = getAllowlistService();
  const userIds = allowlist.getAllowedIds().map(String);
  if (userIds.length === 0) return;

  log.info('Sending daily digest');

  const summary = await buildDailySummary();
  const now = new Date();
  const timeStr = now.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago',
  });

  const message =
    `📊 <b>Daily Digest</b>\n<i>${timeStr}</i>\n\n${summary}\n\n<i>Great work today! 🌙</i>`;

  for (const userId of userIds) {
    await notificationSender.sendToUser(userId, message);
  }

  log.info('Daily digest sent');
}

export function startDailyDigest(): void {
  const scheduleNext = (): void => {
    const msUntil = getNextSummaryMs();
    log.info({ minutesUntil: Math.round(msUntil / 60000) }, 'Next daily digest scheduled');

    setTimeout(async () => {
      try {
        await sendDailySummary();
      } catch (err) {
        log.error({ err }, 'Daily digest failed');
      }
      scheduleNext();
    }, msUntil);
  };

  scheduleNext();
}
