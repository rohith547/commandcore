import cron, { type ScheduledTask } from 'node-cron';
import { listCronJobs, markCronJobRun, type CronJobRecord } from './service';
import { jobService } from '../jobs/service';
import { createLogger } from '../logger';

const log = createLogger('cron:runner');

const activeTasks = new Map<string, ScheduledTask>();

async function runCronJob(job: CronJobRecord): Promise<void> {
  log.info({ name: job.name, action: job.actionType }, 'Running cron job');
  try {
    const params = job.params ? (JSON.parse(job.params) as Record<string, unknown>) : {};
    await jobService.createJob({ actionType: job.actionType, triggeredBy: `cron:${job.name}`, input: params });
    const nextDate = getNextRunDate(job.schedule);
    await markCronJobRun(job.id, nextDate);
  } catch (err) {
    log.error({ err, name: job.name }, 'Cron job failed');
  }
}

function getNextRunDate(schedule: string): Date {
  // Simple heuristic: add 1 minute as placeholder; node-cron handles actual scheduling
  const next = new Date();
  next.setMinutes(next.getMinutes() + 1);
  return next;
}

function scheduleJob(job: CronJobRecord): void {
  if (activeTasks.has(job.name)) {
    activeTasks.get(job.name)?.stop();
    activeTasks.delete(job.name);
  }

  if (!job.enabled) return;

  if (!cron.validate(job.schedule)) {
    log.warn({ name: job.name, schedule: job.schedule }, 'Invalid cron schedule, skipping');
    return;
  }

  const task = cron.schedule(job.schedule, () => {
    void runCronJob(job);
  });

  activeTasks.set(job.name, task);
  log.info({ name: job.name, schedule: job.schedule }, 'Cron job scheduled');
}

export async function startCronRunner(): Promise<void> {
  log.info('Loading cron jobs from database');
  try {
    const jobs = await listCronJobs();
    for (const job of jobs) {
      scheduleJob(job);
    }
    log.info({ count: jobs.filter(j => j.enabled).length }, 'Cron runner started');
  } catch (err) {
    log.error({ err }, 'Failed to load cron jobs on startup');
  }
}

export function reloadCronJob(job: CronJobRecord): void {
  scheduleJob(job);
}

export function removeCronJob(name: string): void {
  const task = activeTasks.get(name);
  if (task) {
    task.stop();
    activeTasks.delete(name);
    log.info({ name }, 'Cron job removed from scheduler');
  }
}

export function stopCronRunner(): void {
  for (const [name, task] of activeTasks) {
    task.stop();
    log.debug({ name }, 'Stopped cron task');
  }
  activeTasks.clear();
  log.info('Cron runner stopped');
}

export function getActiveCount(): number {
  return activeTasks.size;
}
