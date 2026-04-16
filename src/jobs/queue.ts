import { Queue, type ConnectionOptions } from 'bullmq';
import { createLogger } from '../logger';
import { type BullJobData } from './types';

const log = createLogger('queue');

const QUEUE_NAME = 'commandcore-jobs';

let _queue: Queue<BullJobData> | null = null;
let _redisConnection: ConnectionOptions | null = null;

export function getRedisConnection(): ConnectionOptions | null {
  if (_redisConnection) return _redisConnection;

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;

  try {
    const url = new URL(redisUrl);
    _redisConnection = {
      host: url.hostname,
      port: parseInt(url.port || '6379', 10),
      password: url.password || undefined,
      username: url.username || undefined,
    };
    return _redisConnection;
  } catch {
    log.error({ redisUrl }, 'Invalid REDIS_URL format');
    return null;
  }
}

export function getJobQueue(): Queue<BullJobData> | null {
  if (_queue) return _queue;

  const connection = getRedisConnection();
  if (!connection) {
    log.warn('REDIS_URL not configured — using in-memory queue (not suitable for production)');
    return null;
  }

  _queue = new Queue<BullJobData>(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 },
    },
  });

  log.info({ queueName: QUEUE_NAME }, 'BullMQ queue initialized');
  return _queue;
}

export async function getQueueStatus(): Promise<{
  available: boolean;
  waiting?: number;
  active?: number;
  completed?: number;
  failed?: number;
}> {
  const queue = getJobQueue();
  if (!queue) return { available: false };

  try {
    const [waiting, active, completed, failed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
    ]);
    return { available: true, waiting, active, completed, failed };
  } catch (err) {
    log.error({ err }, 'Failed to get queue status');
    return { available: false };
  }
}

export async function closeQueue(): Promise<void> {
  if (_queue) {
    await _queue.close();
    _queue = null;
    log.info('Queue closed');
  }
}

export const QUEUE_NAME_EXPORT = QUEUE_NAME;
