import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { notificationSender } from '../notifications/sender';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const log = createLogger('process-watcher');

export interface WatchedProcessRecord {
  id: string;
  name: string;
  command: string;
  restartCommand: string | null;
  autoRestart: boolean;
  restartCount: number;
  enabled: boolean;
  lastSeen: Date | null;
  lastRestart: Date | null;
  userId: string;
  createdAt: Date;
}

export async function addWatchedProcess(
  name: string,
  command: string,
  userId: string,
  options: { autoRestart?: boolean; restartCommand?: string } = {},
): Promise<WatchedProcessRecord> {
  return prisma.watchedProcess.upsert({
    where: { name },
    create: {
      name, command, userId,
      autoRestart: options.autoRestart ?? false,
      restartCommand: options.restartCommand ?? null,
    },
    update: {
      command, enabled: true, userId,
      autoRestart: options.autoRestart ?? false,
      restartCommand: options.restartCommand ?? null,
    },
  }) as Promise<WatchedProcessRecord>;
}

export async function listWatchedProcesses(): Promise<WatchedProcessRecord[]> {
  return prisma.watchedProcess.findMany({ orderBy: { name: 'asc' } }) as Promise<WatchedProcessRecord[]>;
}

export async function removeWatchedProcess(name: string): Promise<boolean> {
  try {
    await prisma.watchedProcess.delete({ where: { name } });
    return true;
  } catch {
    return false;
  }
}

async function isProcessRunning(command: string): Promise<boolean> {
  try {
    const { stdout } = await execAsync(`pgrep -f "${command.replace(/"/g, '\\"')}" 2>/dev/null || true`);
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

async function attemptRestart(p: WatchedProcessRecord): Promise<boolean> {
  const cmd = p.restartCommand ?? p.command;
  log.info({ process: p.name, cmd }, 'Attempting auto-restart');
  return new Promise((resolve) => {
    const [bin, ...args] = cmd.split(/\s+/);
    const child = spawn(bin, args, {
      detached: true,
      stdio: 'ignore',
      shell: true,
    });
    child.unref();
    // Give it 3s then check if it started
    setTimeout(async () => {
      const running = await isProcessRunning(p.command);
      resolve(running);
    }, 3000);
  });
}

const downCount: Record<string, number> = {};

export async function checkProcesses(): Promise<void> {
  const procs = await prisma.watchedProcess.findMany({ where: { enabled: true } });
  for (const p of procs as WatchedProcessRecord[]) {
    const running = await isProcessRunning(p.command);
    if (running) {
      downCount[p.name] = 0;
      await prisma.watchedProcess.update({ where: { id: p.id }, data: { lastSeen: new Date() } });
    } else {
      downCount[p.name] = (downCount[p.name] ?? 0) + 1;

      // Alert + optionally restart after 2 consecutive misses
      if (downCount[p.name] === 2) {
        log.warn({ process: p.name }, 'Process appears to be down');

        if (p.autoRestart) {
          await notificationSender.broadcast(
            `🟡 <b>Process Down: ${p.name}</b>\n<code>${p.command}</code>\n\n🔄 Auto-restarting…`,
            { parse_mode: 'HTML' },
          );

          const restarted = await attemptRestart(p);
          const now = new Date();

          await prisma.watchedProcess.update({
            where: { id: p.id },
            data: {
              lastRestart: now,
              restartCount: { increment: 1 },
              ...(restarted ? { lastSeen: now } : {}),
            },
          });

          if (restarted) {
            downCount[p.name] = 0;
            await notificationSender.broadcast(
              `✅ <b>Process Restarted: ${p.name}</b>\nBack up after ${p.restartCount + 1} total restart(s)`,
              { parse_mode: 'HTML' },
            );
            log.info({ process: p.name }, 'Process restarted successfully');
          } else {
            await notificationSender.broadcast(
              `🔴 <b>Restart Failed: ${p.name}</b>\nCould not bring it back up. Manual intervention needed.`,
              { parse_mode: 'HTML' },
            );
            log.error({ process: p.name }, 'Auto-restart failed');
          }
        } else {
          await notificationSender.broadcast(
            `🔴 <b>Process Down: ${p.name}</b>\n<code>${p.command}</code>\n\nLast seen: ${p.lastSeen ? p.lastSeen.toLocaleString() : 'never'}\n\n<i>Tip: use /watchproc with --restart to enable auto-restart</i>`,
            { parse_mode: 'HTML' },
          );
        }
      }
    }
  }
}

let procInterval: ReturnType<typeof setInterval> | null = null;

export function startProcessWatcher(intervalMs = 60000): void {
  procInterval = setInterval(() => void checkProcesses(), intervalMs);
  log.info({ intervalMs }, 'Process watcher started');
}

export function stopProcessWatcher(): void {
  if (procInterval) { clearInterval(procInterval); procInterval = null; }
}
