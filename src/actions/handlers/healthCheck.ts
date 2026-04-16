import { actionRegistry } from '../registry';
import { checkDbHealth } from '../../db/client';
import { getQueueStatus } from '../../jobs/queue';

actionRegistry.register({
  name: 'run_health_check',
  description: 'Check health of all system components',
  handler: async (_input) => {
    const [dbOk, queueStatus] = await Promise.all([
      checkDbHealth(),
      getQueueStatus(),
    ]);

    const checks = [
      { name: 'database', ok: dbOk },
      { name: 'queue', ok: queueStatus.available },
      { name: 'process', ok: true },
    ];

    const allOk = checks.every((c) => c.ok);
    const failed = checks.filter((c) => !c.ok).map((c) => c.name);

    const summary = allOk
      ? '✅ All systems healthy'
      : `⚠️ Issues detected: ${failed.join(', ')}`;

    return {
      success: allOk,
      message: summary,
      data: {
        database: dbOk,
        queue: queueStatus,
        memory: process.memoryUsage().heapUsed,
        uptime: process.uptime(),
      },
      summary,
    };
  },
});
