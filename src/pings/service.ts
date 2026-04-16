import { prisma } from '../db/client';
import { alertService } from '../alerts/service';
import { notificationSender } from '../notifications/sender';
import { getAllowlistService } from '../auth/allowlist';
import { createLogger } from '../logger';

const log = createLogger('pings');

export interface PingRecord {
  id: string;
  name: string;
  url: string;
  intervalMinutes: number;
  enabled: boolean;
  lastCheckedAt: Date | null;
  lastStatus: string;
  consecutiveFails: number;
  createdBy: string;
  createdAt: Date;
}

export async function listPings(): Promise<PingRecord[]> {
  return prisma.pingCheck.findMany({ orderBy: { createdAt: 'asc' } }) as Promise<PingRecord[]>;
}

export async function createPing(name: string, url: string, intervalMinutes: number, createdBy: string): Promise<PingRecord> {
  return prisma.pingCheck.create({
    data: { name, url, intervalMinutes, createdBy },
  }) as Promise<PingRecord>;
}

export async function deletePing(name: string): Promise<boolean> {
  const existing = await prisma.pingCheck.findUnique({ where: { name } });
  if (!existing) return false;
  await prisma.pingCheck.delete({ where: { name } });
  return true;
}

export async function togglePing(name: string): Promise<PingRecord | null> {
  const existing = await prisma.pingCheck.findUnique({ where: { name } });
  if (!existing) return null;
  return prisma.pingCheck.update({
    where: { name },
    data: { enabled: !existing.enabled },
  }) as Promise<PingRecord>;
}

async function checkUrl(url: string): Promise<{ ok: boolean; statusCode?: number; ms: number }> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal, redirect: 'follow' });
    clearTimeout(timeout);
    return { ok: res.ok, statusCode: res.status, ms: Date.now() - start };
  } catch {
    return { ok: false, ms: Date.now() - start };
  }
}

export async function runPingChecks(): Promise<void> {
  const now = new Date();
  const pings = await prisma.pingCheck.findMany({ where: { enabled: true } });

  for (const ping of pings) {
    const intervalMs = ping.intervalMinutes * 60 * 1000;
    const lastCheck = ping.lastCheckedAt?.getTime() ?? 0;
    if (now.getTime() - lastCheck < intervalMs) continue;

    const result = await checkUrl(ping.url);
    const wasDown = ping.lastStatus === 'down';
    const isDown = !result.ok;

    await prisma.pingCheck.update({
      where: { id: ping.id },
      data: {
        lastCheckedAt: now,
        lastStatus: isDown ? 'down' : 'up',
        consecutiveFails: isDown ? { increment: 1 } : 0,
      },
    });

    if (isDown && !wasDown) {
      // Just went down
      log.warn({ name: ping.name, url: ping.url }, 'Ping check FAILED');
      await alertService.create({
        severity: 'error',
        title: `🔴 Down: ${ping.name}`,
        message: `${ping.url} is not responding (${result.ms}ms)`,
        source: 'ping-check',
        dedupKey: `ping:${ping.id}:down`,
      });
      // Also send immediate Telegram message (don't wait for alert polling)
      const ids = getAllowlistService().getAllowedIds();
      for (const id of ids) {
        await notificationSender.sendToUser(String(id),
          `🔴 <b>DOWN:</b> <a href="${ping.url}">${ping.name}</a>\n<i>Not responding after ${result.ms}ms</i>`,
        );
      }
    } else if (!isDown && wasDown) {
      // Recovered
      log.info({ name: ping.name }, 'Ping check recovered');
      await alertService.create({
        severity: 'info',
        title: `🟢 Recovered: ${ping.name}`,
        message: `${ping.url} is back up (${result.ms}ms response)`,
        source: 'ping-check',
      });
      const ids = getAllowlistService().getAllowedIds();
      for (const id of ids) {
        await notificationSender.sendToUser(String(id),
          `🟢 <b>RECOVERED:</b> <a href="${ping.url}">${ping.name}</a> (${result.ms}ms)`,
        );
      }
    }
  }
}

let _timer: ReturnType<typeof setInterval> | null = null;

export function startPingRunner(intervalMs = 60_000): void {
  log.info('Ping runner started');
  void runPingChecks();
  _timer = setInterval(() => { void runPingChecks(); }, intervalMs);
}

export function stopPingRunner(): void {
  if (_timer) { clearInterval(_timer); _timer = null; }
}
