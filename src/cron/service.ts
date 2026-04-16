import { prisma } from '../db/client';
import { actionRegistry } from '../actions/registry';
import { createLogger } from '../logger';

const log = createLogger('cron:service');

export interface CronJobRecord {
  id: string;
  name: string;
  schedule: string;
  actionType: string;
  params: string | null;
  enabled: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdBy: string;
  createdAt: Date;
}

export async function listCronJobs(): Promise<CronJobRecord[]> {
  return prisma.cronJob.findMany({ orderBy: { createdAt: 'asc' } });
}

export async function createCronJob(
  name: string,
  schedule: string,
  actionType: string,
  createdBy: string,
  params?: Record<string, unknown>,
): Promise<CronJobRecord> {
  if (!actionRegistry.has(actionType)) {
    throw new Error(`Unknown action: ${actionType}. Use /settings to see registered actions.`);
  }
  const job = await prisma.cronJob.create({
    data: {
      name,
      schedule,
      actionType,
      params: params ? JSON.stringify(params) : null,
      createdBy,
    },
  });
  log.info({ name, schedule, actionType }, 'Cron job created');
  return job;
}

export async function deleteCronJob(name: string): Promise<CronJobRecord | null> {
  const job = await prisma.cronJob.findUnique({ where: { name } });
  if (!job) return null;
  await prisma.cronJob.delete({ where: { name } });
  log.info({ name }, 'Cron job deleted');
  return job;
}

export async function toggleCronJob(name: string): Promise<CronJobRecord | null> {
  const job = await prisma.cronJob.findUnique({ where: { name } });
  if (!job) return null;
  const updated = await prisma.cronJob.update({
    where: { name },
    data: { enabled: !job.enabled },
  });
  log.info({ name, enabled: updated.enabled }, 'Cron job toggled');
  return updated;
}

export async function markCronJobRun(id: string, nextRunAt: Date): Promise<void> {
  await prisma.cronJob.update({
    where: { id },
    data: { lastRunAt: new Date(), nextRunAt },
  });
}
