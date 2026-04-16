import { prisma } from '../db/client';

export interface TimeEntryRecord {
  id: string;
  project: string;
  userId: string;
  startedAt: Date;
  stoppedAt: Date | null;
  durationMs: number | null;
  note: string | null;
}

export async function startTimer(project: string, userId: string): Promise<TimeEntryRecord> {
  // Stop any active timer first
  const active = await prisma.timeEntry.findFirst({
    where: { userId, stoppedAt: null },
  });
  if (active) {
    const now = new Date();
    await prisma.timeEntry.update({
      where: { id: active.id },
      data: { stoppedAt: now, durationMs: now.getTime() - active.startedAt.getTime() },
    });
  }
  return prisma.timeEntry.create({ data: { project, userId } }) as Promise<TimeEntryRecord>;
}

export async function stopTimer(userId: string): Promise<TimeEntryRecord | null> {
  const active = await prisma.timeEntry.findFirst({
    where: { userId, stoppedAt: null },
  });
  if (!active) return null;
  const now = new Date();
  return prisma.timeEntry.update({
    where: { id: active.id },
    data: { stoppedAt: now, durationMs: now.getTime() - active.startedAt.getTime() },
  }) as Promise<TimeEntryRecord>;
}

export async function getActiveTimer(userId: string): Promise<TimeEntryRecord | null> {
  return prisma.timeEntry.findFirst({ where: { userId, stoppedAt: null } }) as Promise<TimeEntryRecord | null>;
}

export async function listTimeEntries(userId: string, limit = 10): Promise<TimeEntryRecord[]> {
  return prisma.timeEntry.findMany({
    where: { userId, stoppedAt: { not: null } },
    orderBy: { startedAt: 'desc' },
    take: limit,
  }) as Promise<TimeEntryRecord[]>;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
