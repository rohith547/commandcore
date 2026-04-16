import { execSync } from 'child_process';
import { createLogger } from '../logger';

const log = createLogger('monitor');

export type AppStatus = 'online' | 'stopped' | 'errored' | 'unknown';

export interface MonitoredApp {
  name: string;
  status: AppStatus;
  uptime: number | null;   // seconds
  restarts: number;
  memory: number | null;   // bytes
  pid: number | null;
}

// Apps to watch — excludes commandcore itself
const WATCHED_APPS = ['habitpilot', 'x-pilot', 'linkedinpilot', 'tradingpilot'];

export function getAppsStatus(): MonitoredApp[] {
  try {
    const raw = execSync('pm2 jlist', { encoding: 'utf8', timeout: 10000 });
    const all: Array<{
      name: string;
      pid: number;
      pm2_env: {
        status: string;
        pm_uptime: number;
        restart_time: number;
        created_at: number;
      };
      monit: { memory: number };
    }> = JSON.parse(raw);

    const results: MonitoredApp[] = WATCHED_APPS.map((appName) => {
      const app = all.find((a) => a.name === appName);
      if (!app) {
        return { name: appName, status: 'unknown', uptime: null, restarts: 0, memory: null, pid: null };
      }

      const uptimeMs = app.pm2_env.status === 'online'
        ? Date.now() - app.pm2_env.pm_uptime
        : null;

      return {
        name: app.name,
        status: app.pm2_env.status as AppStatus,
        uptime: uptimeMs !== null ? Math.floor(uptimeMs / 1000) : null,
        restarts: app.pm2_env.restart_time ?? 0,
        memory: app.monit?.memory ?? null,
        pid: app.pid ?? null,
      };
    });

    return results;
  } catch (err) {
    log.error({ err }, 'Failed to get PM2 app status');
    return WATCHED_APPS.map((name) => ({
      name, status: 'unknown', uptime: null, restarts: 0, memory: null, pid: null,
    }));
  }
}

export function formatAppStatus(apps: MonitoredApp[]): string {
  const lines = apps.map((app) => {
    const icon = app.status === 'online' ? '✅' : app.status === 'errored' ? '❌' : app.status === 'stopped' ? '⏹️' : '❓';
    const mem = app.memory ? ` · ${Math.round(app.memory / 1024 / 1024)}MB` : '';
    const restarts = app.restarts > 0 ? ` · ↺${app.restarts}` : '';
    const uptime = app.uptime !== null ? ` · up ${formatUptime(app.uptime)}` : '';
    return `${icon} <b>${app.name}</b>${uptime}${mem}${restarts}`;
  });
  return lines.join('\n');
}

export function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`;
}
