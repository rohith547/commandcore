import { checkDbHealth } from '../db/client';
import { getQueueStatus } from '../jobs/queue';
import { createLogger } from '../logger';

const log = createLogger('health');
const startTime = Date.now();

export interface HealthCheckResult {
  name: string;
  status: 'ok' | 'fail';
  message?: string;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptime: number;
  version: string;
  environment: string;
  checks: HealthCheckResult[];
}

export class HealthChecker {
  private readonly version: string;
  private readonly env: string;

  constructor(version = '1.0.0', env = 'development') {
    this.version = version;
    this.env = env;
  }

  async check(): Promise<HealthStatus> {
    const checks: HealthCheckResult[] = [];

    // DB check
    const dbOk = await checkDbHealth();
    checks.push({ name: 'database', status: dbOk ? 'ok' : 'fail', message: dbOk ? undefined : 'Database unreachable' });

    // Queue check
    const queueStatus = await getQueueStatus();
    // Not having Redis configured is a warning, not a failure
    checks.push({
      name: 'queue',
      status: 'ok',
      message: queueStatus.available
        ? `waiting=${queueStatus.waiting ?? 0} active=${queueStatus.active ?? 0}`
        : 'in-memory (no Redis)',
    });

    // Memory check
    const memUsage = process.memoryUsage();
    const heapUsedMb = Math.round(memUsage.heapUsed / 1024 / 1024);
    const heapTotalMb = Math.round(memUsage.heapTotal / 1024 / 1024);
    checks.push({ name: 'memory', status: 'ok', message: `heap ${heapUsedMb}MB / ${heapTotalMb}MB` });

    const failedChecks = checks.filter((c) => c.status === 'fail');
    const status = failedChecks.length === 0
      ? 'healthy'
      : failedChecks.some((c) => c.name === 'database')
        ? 'unhealthy'
        : 'degraded';

    return {
      status,
      uptime: Math.floor((Date.now() - startTime) / 1000),
      version: this.version,
      environment: this.env,
      checks,
    };
  }

  async isReady(): Promise<boolean> {
    const dbOk = await checkDbHealth();
    return dbOk;
  }
}

export const healthChecker = new HealthChecker(
  process.env.APP_VERSION ?? '1.0.0',
  process.env.NODE_ENV ?? 'development'
);
