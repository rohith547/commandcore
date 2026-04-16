import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { getJobQueue } from './queue';
import { type CreateJobInput, type JobRecord, type JobListOptions, type JobStatus } from './types';
import { actionRegistry } from '../actions/registry';
import { notificationSender } from '../notifications/sender';

const log = createLogger('job-service');

// In-memory queue for when Redis is not available
const inMemoryQueue: Array<() => Promise<void>> = [];
let isProcessingInMemory = false;

async function processInMemoryQueue(): Promise<void> {
  if (isProcessingInMemory) return;
  isProcessingInMemory = true;
  while (inMemoryQueue.length > 0) {
    const task = inMemoryQueue.shift();
    if (task) {
      try { await task(); } catch { /* logged in task */ }
    }
  }
  isProcessingInMemory = false;
}

class JobService {
  async createJob(input: CreateJobInput): Promise<JobRecord> {
    const correlationId = input.correlationId ?? crypto.randomUUID();

    const job = await prisma.job.create({
      data: {
        actionType: input.actionType,
        status: 'queued',
        input: input.input ? JSON.stringify(input.input) : null,
        triggeredBy: input.triggeredBy,
        correlationId,
        maxAttempts: input.maxAttempts ?? actionRegistry.get(input.actionType)?.maxAttempts ?? 3,
      },
    });

    log.info({ jobId: job.id, actionType: job.actionType, triggeredBy: job.triggeredBy }, 'Job created');

    const bullQueue = getJobQueue();
    if (bullQueue) {
      await bullQueue.add(
        input.actionType,
        {
          jobId: job.id,
          actionType: input.actionType,
          input: input.input ?? {},
          triggeredBy: input.triggeredBy,
          correlationId,
        },
        { jobId: job.id, attempts: input.maxAttempts ?? 3 }
      );
    } else {
      // In-memory fallback: process async without Redis
      const { actionRegistry } = await import('../actions/registry');
      const jobId = job.id;
      const actionType = input.actionType;
      const actionInput = input.input ?? {};

      inMemoryQueue.push(async () => {
        await this.markRunning(jobId);
        try {
          const result = await actionRegistry.execute(actionType, {
            triggeredBy: input.triggeredBy,
            correlationId,
            params: actionInput,
          });
          await this.markSuccess(jobId, result);
        } catch (err) {
          await this.markFailed(jobId, err instanceof Error ? err : new Error(String(err)));
        }
      });

      setImmediate(() => void processInMemoryQueue());
    }

    return job as JobRecord;
  }

  async getJob(id: string): Promise<JobRecord | null> {
    return prisma.job.findUnique({ where: { id } }) as Promise<JobRecord | null>;
  }

  async listJobs(options: JobListOptions = {}): Promise<JobRecord[]> {
    const { status, limit = 20, offset = 0 } = options;
    return prisma.job.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    }) as Promise<JobRecord[]>;
  }

  async cancelJob(id: string): Promise<boolean> {
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) return false;
    if (['success', 'failed', 'cancelled'].includes(job.status)) return false;

    await prisma.job.update({
      where: { id },
      data: { status: 'cancelled', completedAt: new Date() },
    });

    // Try to remove from BullMQ queue
    const queue = getJobQueue();
    if (queue) {
      try {
        const bullJob = await queue.getJob(id);
        if (bullJob) await bullJob.remove();
      } catch (err) {
        log.warn({ err, jobId: id }, 'Could not remove job from queue');
      }
    }

    log.info({ jobId: id }, 'Job cancelled');
    return true;
  }

  async markRunning(id: string): Promise<void> {
    await prisma.job.update({
      where: { id },
      data: { status: 'running', startedAt: new Date(), attempts: { increment: 1 } },
    });
  }

  async markSuccess(id: string, output: unknown): Promise<void> {
    const job = await prisma.job.findUnique({ where: { id } });
    const now = new Date();
    const durationMs = job?.startedAt ? now.getTime() - job.startedAt.getTime() : null;

    const updated = await prisma.job.update({
      where: { id },
      data: {
        status: 'success',
        completedAt: now,
        durationMs,
        output: typeof output === 'string' ? output : JSON.stringify(output),
      },
    });
    log.info({ jobId: id, durationMs }, 'Job succeeded');

    // Push result to Telegram (fire-and-forget)
    notificationSender.broadcastJobResult({ ...updated, triggeredBy: job?.triggeredBy ?? 'unknown' } as JobRecord).catch(
      (err) => log.warn({ err }, 'Failed to broadcast job success'),
    );
  }

  async markFailed(id: string, error: Error): Promise<void> {
    const job = await prisma.job.findUnique({ where: { id } });
    const now = new Date();
    const durationMs = job?.startedAt ? now.getTime() - job.startedAt.getTime() : null;
    const isDead = job ? job.attempts >= job.maxAttempts : false;

    const updated = await prisma.job.update({
      where: { id },
      data: {
        status: isDead ? 'dead' : 'failed',
        completedAt: now,
        durationMs,
        errorMessage: error.message,
        errorStack: error.stack?.slice(0, 2000),
      },
    });

    if (isDead) {
      log.error({ jobId: id, error: error.message }, 'Job moved to dead letter queue');
    } else {
      log.error({ jobId: id, error: error.message }, 'Job failed');
    }

    // Always push failures/dead jobs to Telegram (fire-and-forget)
    notificationSender.broadcastJobResult({ ...updated, triggeredBy: job?.triggeredBy ?? 'unknown' } as JobRecord).catch(
      (err) => log.warn({ err }, 'Failed to broadcast job failure'),
    );
  }

  async retryDeadJob(jobIdPrefix: string, triggeredBy: string): Promise<JobRecord | null> {
    const job = await prisma.job.findFirst({
      where: { id: { startsWith: jobIdPrefix }, status: 'dead' },
    });
    if (!job) return null;

    return this.createJob({
      actionType: job.actionType,
      triggeredBy,
      input: job.input ? (JSON.parse(job.input) as Record<string, unknown>) : {},
      maxAttempts: job.maxAttempts,
    });
  }

  async addJobLog(jobId: string, level: string, message: string, meta?: unknown): Promise<void> {
    await prisma.jobLog.create({
      data: {
        jobId,
        level,
        message,
        meta: meta ? JSON.stringify(meta) : null,
      },
    });
  }

  async getJobLogs(jobId: string, limit = 50): Promise<{ level: string; message: string; timestamp: Date }[]> {
    return prisma.jobLog.findMany({
      where: { jobId },
      orderBy: { timestamp: 'asc' },
      take: limit,
      select: { level: true, message: true, timestamp: true },
    });
  }
}

export const jobService = new JobService();
