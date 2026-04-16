import si from 'systeminformation';
import { prisma } from '../db/client';
import { alertService } from '../alerts/service';
import { createLogger } from '../logger';

const log = createLogger('sysmon');

const THRESHOLDS = {
  cpuPct: 85,
  ramPct: 90,
  diskPct: 90,
  tempC: 75,
};

const alertedFor = new Set<string>();

export interface SysStats {
  cpuPct: number;
  ramPct: number;
  diskPct: number;
  tempC: number | null;
  uptimeSec: number;
}

export async function collectSysStats(): Promise<SysStats> {
  const [cpuLoad, mem, disk, temp] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.fsSize(),
    si.cpuTemperature().catch(() => ({ main: null })),
  ]);

  const cpuPct = Math.round(cpuLoad.currentLoad);
  const ramPct = Math.round((mem.used / mem.total) * 100);
  const mainDisk = disk.find((d) => d.mount === '/') ?? disk[0];
  const diskPct = mainDisk ? Math.round((mainDisk.used / mainDisk.size) * 100) : 0;
  const tempC = typeof temp.main === 'number' && temp.main > 0 ? Math.round(temp.main) : null;
  const uptimeSec = si.time().uptime;

  return { cpuPct, ramPct, diskPct, tempC, uptimeSec };
}

export async function checkAndStore(): Promise<void> {
  try {
    const stats = await collectSysStats();

    await prisma.sysMetric.create({
      data: { cpuPct: stats.cpuPct, ramPct: stats.ramPct, diskPct: stats.diskPct, tempC: stats.tempC },
    });

    // Keep only last 24h of metrics
    await prisma.sysMetric.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });

    await checkThreshold('cpu', stats.cpuPct, THRESHOLDS.cpuPct, 'CPU');
    await checkThreshold('ram', stats.ramPct, THRESHOLDS.ramPct, 'RAM');
    await checkThreshold('disk', stats.diskPct, THRESHOLDS.diskPct, 'Disk');
    if (stats.tempC !== null) {
      await checkThreshold('temp', stats.tempC, THRESHOLDS.tempC, 'CPU Temp', '°C');
    }

    // Clear cooldowns when resource recovers
    for (const [key, value, threshold] of [
      ['cpu', stats.cpuPct, THRESHOLDS.cpuPct],
      ['ram', stats.ramPct, THRESHOLDS.ramPct],
      ['disk', stats.diskPct, THRESHOLDS.diskPct],
    ] as [string, number, number][]) {
      if (value < threshold * 0.8) alertedFor.delete(key);
    }
  } catch (err) {
    log.error({ err }, 'sysmon check failed');
  }
}

async function checkThreshold(
  key: string, value: number, threshold: number, label: string, unit = '%',
): Promise<void> {
  if (value >= threshold && !alertedFor.has(key)) {
    alertedFor.add(key);
    const severity = value >= threshold * 1.1 ? 'critical' : 'warning';
    await alertService.create({
      severity,
      title: `⚠️ High ${label}: ${value}${unit}`,
      message: `${label} usage is at ${value}${unit} (threshold: ${threshold}${unit})`,
      source: 'sysmon',
      dedupKey: `sysmon:${key}`,
    });
  }
}

export function formatSysStats(stats: SysStats): string {
  const bar = (pct: number) => {
    const filled = Math.round(pct / 10);
    const icon = pct >= 90 ? '🔴' : pct >= 70 ? '🟡' : '🟢';
    return `${icon} ${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${pct}%`;
  };

  const lines = [
    '🖥️ <b>System Monitor</b>\n',
    `<b>CPU </b>  ${bar(stats.cpuPct)}`,
    `<b>RAM </b>  ${bar(stats.ramPct)}`,
    `<b>Disk</b>  ${bar(stats.diskPct)}`,
  ];

  if (stats.tempC !== null) {
    const tempIcon = stats.tempC >= 75 ? '🔴' : stats.tempC >= 60 ? '🟡' : '🟢';
    lines.push(`<b>Temp</b>  ${tempIcon} ${stats.tempC}°C`);
  }

  const days = Math.floor(stats.uptimeSec / 86400);
  const hours = Math.floor((stats.uptimeSec % 86400) / 3600);
  const mins = Math.floor((stats.uptimeSec % 3600) / 60);
  lines.push(`\n<i>Uptime: ${days}d ${hours}h ${mins}m</i>`);

  return lines.join('\n');
}

let _timer: ReturnType<typeof setInterval> | null = null;

export function startSysMonitor(intervalMs = 60_000): void {
  log.info({ intervalMs }, 'System monitor started');
  void checkAndStore();
  _timer = setInterval(() => { void checkAndStore(); }, intervalMs);
}

export function stopSysMonitor(): void {
  if (_timer) { clearInterval(_timer); _timer = null; }
}
