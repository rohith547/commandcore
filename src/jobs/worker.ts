import { Worker, type ConnectionOptions } from 'bullmq';
import { createLogger } from '../logger';
import { actionRegistry } from '../actions/registry';
import { jobService } from './service';
import { getRedisConnection, QUEUE_NAME_EXPORT } from './queue';
import { type BullJobData } from './types';

const log = createLogger('worker');

let _worker: Worker<BullJobData> | null = null;

export function startWorker(): Worker<BullJobData> | null {
  const connection = getRedisConnection() as ConnectionOptions | null;
  if (!connection) {
    log.warn('Redis not configured — BullMQ worker not started (using in-memory queue)');
    return null;
  }

  _worker = new Worker<BullJobData>(
    QUEUE_NAME_EXPORT,
    async (job) => {
      const { jobId, actionType, input, triggeredBy, correlationId } = job.data;
      const jobLog = createLogger(`worker:${jobId.slice(0, 8)}`);

      jobLog.info({ actionType, triggeredBy }, 'Processing job');
      await jobService.markRunning(jobId);

      try {
        const result = await actionRegistry.execute(actionType, {
          triggeredBy,
          correlationId,
          params: input,
        });

        await jobService.markSuccess(jobId, result);
        await jobService.addJobLog(jobId, 'info', result.message);
        jobLog.info({ actionType }, 'Job completed successfully');

        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        await jobService.markFailed(jobId, error);
        await jobService.addJobLog(jobId, 'error', error.message);
        jobLog.error({ err: error.message }, 'Job failed');
        throw error;
      }
    },
    {
      connection,
      concurrency: 5,
    }
  );

  _worker.on('completed', (job) => {
    log.info({ jobId: job.data.jobId, actionType: job.data.actionType }, 'Worker: job completed');
  });

  _worker.on('failed', (job, err) => {
    log.error({ jobId: job?.data.jobId, err: err.message }, 'Worker: job failed');
  });

  _worker.on('error', (err) => {
    log.error({ err: err.message }, 'Worker error');
  });

  log.info('BullMQ worker started');
  return _worker;
}

export async function stopWorker(): Promise<void> {
  if (_worker) {
    await _worker.close();
    _worker = null;
    log.info('Worker stopped');
  }
}
