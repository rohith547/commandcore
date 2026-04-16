import { createLogger } from '../logger';
import { getAppsStatus, formatAppStatus, type MonitoredApp } from './pm2Monitor';
import { notificationSender } from '../notifications/sender';
import { getAllowlistService } from '../auth/allowlist';

const log = createLogger('monitor:watcher');

// Check interval — default 1 hour (3600000ms), configurable via env
const CHECK_INTERVAL_MS = parseInt(process.env.MONITOR_INTERVAL_MS ?? '3600000', 10);

// Track last known status to detect changes
const lastKnownStatus = new Map<string, string>();

let watcherTimer: NodeJS.Timeout | null = null;

async function sendAlert(message: string): Promise<void> {
  try {
    const allowlist = getAllowlistService();
    const userIds = allowlist.getAllowedIds();
    for (const id of userIds) {
      await notificationSender.sendToUser(String(id), message);
    }
  } catch (err) {
    log.error({ err }, 'Failed to send monitor alert');
  }
}

async function runCheck(alertOnChange = true): Promise<MonitoredApp[]> {
  log.info('Running Pi app status check');
  const apps = getAppsStatus();

  if (alertOnChange) {
    const down = apps.filter((a) => a.status !== 'online');
    const recovered = apps.filter(
      (a) => a.status === 'online' && lastKnownStatus.get(a.name) !== 'online'
        && lastKnownStatus.has(a.name)
    );

    // Alert on any newly downed app
    for (const app of apps) {
      const prev = lastKnownStatus.get(app.name);
      if (prev === 'online' && app.status !== 'online') {
        log.warn({ app: app.name, status: app.status }, 'App went down');
        await sendAlert(
          `🚨 <b>${app.name} is DOWN</b>\n\nStatus: <code>${app.status}</code>\n\nFix: <code>pm2 restart ${app.name}</code>`
        );
      }
      lastKnownStatus.set(app.name, app.status);
    }

    // Alert on recovered apps
    for (const app of recovered) {
      log.info({ app: app.name }, 'App recovered');
      await sendAlert(
        `✅ <b>${app.name} is back online</b>\n\nRestarts: ${app.restarts}`
      );
    }

    if (down.length > 0) {
      log.warn({ down: down.map((a) => a.name) }, 'Apps currently down');
    }
  } else {
    // First run — just seed state without alerting
    for (const app of apps) {
      lastKnownStatus.set(app.name, app.status);
    }
  }

  return apps;
}

export function startAppWatcher(): void {
  const intervalMins = Math.round(CHECK_INTERVAL_MS / 60000);
  log.info({ intervalMins }, 'Starting Pi app watcher');

  // Seed initial state silently
  runCheck(false).catch((err) => log.error({ err }, 'Initial check failed'));

  watcherTimer = setInterval(() => {
    runCheck(true).catch((err) => log.error({ err }, 'Scheduled check failed'));
  }, CHECK_INTERVAL_MS);

  watcherTimer.unref(); // Don't block process exit
}

export function stopAppWatcher(): void {
  if (watcherTimer) {
    clearInterval(watcherTimer);
    watcherTimer = null;
    log.info('Pi app watcher stopped');
  }
}

// Manual check — used by /appstatus command
export async function checkNow(): Promise<MonitoredApp[]> {
  return runCheck(true);
}

export { formatAppStatus };
