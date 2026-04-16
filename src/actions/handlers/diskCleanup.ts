import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import { prisma } from '../../db/client';
import { actionRegistry } from '../registry';
import { createLogger } from '../../logger';

const execAsync = promisify(exec);
const log = createLogger('action:disk-cleanup');

const paramsSchema = z.object({
  olderThanDays: z.number().int().min(1).max(365).default(30),
  cleanLogs: z.boolean().default(true),
  cleanOldJobs: z.boolean().default(true),
});

actionRegistry.register({
  name: 'disk_cleanup',
  description: 'Remove old job records, logs, and temp files to free disk space',
  paramsSchema,
  maxAttempts: 2,
  handler: async (input) => {
    const { olderThanDays, cleanLogs, cleanOldJobs } = input.params as z.infer<typeof paramsSchema>;
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    const report: string[] = [];

    if (cleanOldJobs) {
      const deleted = await prisma.job.deleteMany({
        where: {
          completedAt: { lt: cutoff },
          status: { in: ['success', 'failed', 'cancelled', 'dead'] },
        },
      });
      report.push(`🗑️ Removed ${deleted.count} old jobs (>${olderThanDays}d)`);
      log.info({ count: deleted.count }, 'Old jobs deleted');
    }

    if (cleanLogs) {
      // Remove orphaned job logs (whose jobs were just deleted)
      const orphaned = await prisma.jobLog.deleteMany({
        where: { job: { is: undefined } },
      });
      report.push(`🗑️ Removed ${orphaned.count} orphaned job logs`);

      // Clean old read alerts
      const alerts = await prisma.alert.deleteMany({
        where: { isRead: true, createdAt: { lt: cutoff } },
      });
      report.push(`🗑️ Removed ${alerts.count} old read alerts`);

      // Clean old webhook events
      const webhooks = await prisma.webhookEvent.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      report.push(`🗑️ Removed ${webhooks.count} old webhook events`);
    }

    // Get current disk usage
    try {
      const { stdout } = await execAsync('df -h / | tail -1', { timeout: 5_000 });
      report.push(`💾 Disk: ${stdout.trim()}`);
    } catch {
      // disk check is best-effort
    }

    const summary = report.join('\n');
    log.info('Disk cleanup completed');
    return { success: true, message: summary, summary: `🧹 Cleanup done (${olderThanDays}d cutoff)` };
  },
});
