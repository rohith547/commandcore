import { createLogger } from '../logger';
import { getWeather } from '../weather/service';
import { getAppsStatus, type MonitoredApp } from '../monitor/pm2Monitor';
import { notificationSender } from '../notifications/sender';
import { getAllowlistService } from '../auth/allowlist';
import { getPendingTasks } from '../tasks/service';

const log = createLogger('briefing');
const BRIEFING_HOUR_CST = 8; // 8 AM CST = 14 UTC
const CST_OFFSET = -6; // CST is UTC-6

function getNextBriefingMs(): number {
  const now = new Date();
  const cstHour = (now.getUTCHours() + 24 + CST_OFFSET) % 24;
  const cstMinutes = now.getUTCMinutes();

  let msUntilBriefing: number;
  if (cstHour < BRIEFING_HOUR_CST || (cstHour === BRIEFING_HOUR_CST && cstMinutes === 0)) {
    // Today's briefing is upcoming
    const msUntilHour = ((BRIEFING_HOUR_CST - cstHour) * 60 - cstMinutes) * 60 * 1000;
    msUntilBriefing = msUntilHour;
  } else {
    // Today's briefing already passed, schedule for tomorrow
    const remainingTodayMs = ((24 - cstHour + BRIEFING_HOUR_CST) * 60 - cstMinutes) * 60 * 1000;
    msUntilBriefing = remainingTodayMs;
  }

  return msUntilBriefing;
}

async function sendMorningBriefing(): Promise<void> {
  const allowlistService = getAllowlistService();
  const userIds = allowlistService.getAllowedIds().map(String);
  if (userIds.length === 0) return;

  log.info('Sending morning briefing');

  // Gather data in parallel
  const [weather, appStatuses] = await Promise.allSettled([
    getWeather('Little Elm'),
    getAppsStatus(),
  ]);

  // Weather section
  let weatherText = '🌤️ Weather unavailable';
  if (weather.status === 'fulfilled' && weather.value) {
    const w = weather.value;
    weatherText = `🌡️ ${w.temperature}°F, ${w.condition}\n💨 Wind: ${w.windSpeed} mph | 💧 Humidity: ${w.humidity}%`;
  }

  // App status section
  let appsText = '📡 App status unavailable';
  if (appStatuses.status === 'fulfilled') {
    const apps = appStatuses.value as MonitoredApp[];
    const upCount = apps.filter((a: MonitoredApp) => a.status === 'online').length;
    const downApps = apps.filter((a: MonitoredApp) => a.status !== 'online').map((a: MonitoredApp) => a.name);
    if (downApps.length === 0) {
      appsText = `✅ All ${upCount} apps running`;
    } else {
      appsText = `⚠️ ${upCount}/${apps.length} apps up | Down: ${downApps.join(', ')}`;
    }
  }

  // Tasks section — sorted by priority with nudges for high priority
  let tasksText = '✅ No pending tasks — clean slate!';
  try {
    const allTasks = await getPendingTasks(userIds[0]);
    if (allTasks.length > 0) {
      const high = allTasks.filter(t => t.priority === 'high');
      const medium = allTasks.filter(t => t.priority === 'medium');
      const low = allTasks.filter(t => t.priority === 'low');

      const lines: string[] = [`${allTasks.length} pending task${allTasks.length !== 1 ? 's' : ''}:`];
      if (high.length > 0) {
        lines.push(`\n🔴 <b>Do these today:</b>`);
        high.forEach(t => lines.push(`  • ${t.title} <i>#${t.category}</i>`));
      }
      if (medium.length > 0) {
        lines.push(`\n🟡 Medium (${medium.length}): ${medium.map(t => t.title).join(', ')}`);
      }
      if (low.length > 0) {
        lines.push(`🟢 Low (${low.length}): ${low.map(t => t.title).join(', ')}`);
      }
      tasksText = lines.join('\n');
    }
  } catch { /* non-fatal */ }

  const now = new Date();
  const timeStr = now.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
    timeZone: 'America/Chicago',
  });

  const message =
    `☀️ <b>Good Morning! Daily Briefing</b>\n` +
    `<i>${timeStr}</i>\n\n` +
    `<b>Little Elm Weather</b>\n${weatherText}\n\n` +
    `<b>Pi Apps</b>\n${appsText}\n\n` +
    `<b>Tasks</b>\n${tasksText}\n\n` +
    `<i>Have a productive day! 💪</i>`;

  for (const userId of userIds) {
    await notificationSender.sendToUser(userId, message);
  }

  log.info('Morning briefing sent');
}

export function startMorningBriefing(): void {
  const scheduleNext = (): void => {
    const msUntil = getNextBriefingMs();
    const minutesUntil = Math.round(msUntil / 60000);
    log.info({ minutesUntil }, 'Next morning briefing scheduled');

    setTimeout(async () => {
      try {
        await sendMorningBriefing();
      } catch (err) {
        log.error({ err }, 'Morning briefing failed');
      }
      scheduleNext(); // Schedule for next day
    }, msUntil);
  };

  scheduleNext();
}
