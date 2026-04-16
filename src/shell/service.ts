import { exec } from 'child_process';
import { promisify } from 'util';
import { prisma } from '../db/client';
import { createLogger } from '../logger';

const execAsync = promisify(exec);
const log = createLogger('shell');

const MAX_OUTPUT = 3000;
const EXEC_TIMEOUT = 30_000;

export interface SafeCommandRecord {
  id: string;
  name: string;
  command: string;
  description: string | null;
  createdBy: string;
  createdAt: Date;
}

export async function listCommands(): Promise<SafeCommandRecord[]> {
  return prisma.safeCommand.findMany({ orderBy: { name: 'asc' } }) as Promise<SafeCommandRecord[]>;
}

export async function registerCommand(
  name: string, command: string, description: string | undefined, createdBy: string,
): Promise<SafeCommandRecord> {
  return prisma.safeCommand.upsert({
    where: { name },
    create: { name, command, description: description ?? null, createdBy },
    update: { command, description: description ?? null },
  }) as Promise<SafeCommandRecord>;
}

export async function removeCommand(name: string): Promise<boolean> {
  const existing = await prisma.safeCommand.findUnique({ where: { name } });
  if (!existing) return false;
  await prisma.safeCommand.delete({ where: { name } });
  return true;
}

export async function runCommand(
  name: string,
  extraArgs: string[] = [],
): Promise<{ success: boolean; output: string; durationMs: number }> {
  const cmd = await prisma.safeCommand.findUnique({ where: { name } });
  if (!cmd) {
    return { success: false, output: `Unknown command: ${name}`, durationMs: 0 };
  }

  // Sanitize extra args — no shell metacharacters
  const safe = extraArgs
    .map((a) => a.replace(/[;&|`$<>\\'"!{}()]/g, ''))
    .filter(Boolean)
    .join(' ');

  const fullCmd = safe ? `${cmd.command} ${safe}` : cmd.command;
  log.info({ name, fullCmd }, 'Running safe command');

  const start = Date.now();
  try {
    const { stdout, stderr } = await execAsync(fullCmd, { timeout: EXEC_TIMEOUT });
    const output = (stdout + stderr).trim().slice(0, MAX_OUTPUT);
    const durationMs = Date.now() - start;
    log.info({ name, durationMs }, 'Safe command completed');
    return { success: true, output: output || '(no output)', durationMs };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    const output = (error.message + '\n' + ((err as { stdout?: string }).stdout ?? '')).trim().slice(0, MAX_OUTPUT);
    return { success: false, output, durationMs: Date.now() - start };
  }
}
