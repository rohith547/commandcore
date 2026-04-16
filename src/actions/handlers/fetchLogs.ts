import { z } from 'zod';
import { actionRegistry } from '../registry';
import { prisma } from '../../db/client';
import { truncate } from '../../utils/format';

const paramsSchema = z.object({
  jobId: z.string().optional(),
  level: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

actionRegistry.register({
  name: 'fetch_logs',
  description: 'Fetch recent job logs',
  paramsSchema,
  handler: async (input) => {
    const params = input.params as z.infer<typeof paramsSchema>;

    const where: Record<string, unknown> = {};
    if (params.jobId) where.jobId = params.jobId;
    if (params.level) where.level = params.level;

    const logs = await prisma.jobLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: params.limit,
      select: { level: true, message: true, timestamp: true, jobId: true },
    });

    if (logs.length === 0) {
      return {
        success: true,
        message: 'No logs found for the given criteria.',
        summary: '📋 No logs found',
      };
    }

    const formatted = logs
      .slice(0, 10)
      .map(
        (l) =>
          `[${l.level.toUpperCase()}] ${new Date(l.timestamp).toLocaleTimeString()} — ${truncate(l.message, 80)}`
      )
      .join('\n');

    const summary =
      logs.length > 10
        ? `${formatted}\n\n... and ${logs.length - 10} more logs`
        : formatted;

    return {
      success: true,
      message: summary,
      data: { count: logs.length, logs: logs.slice(0, 10) },
      summary: `📋 ${logs.length} log entries retrieved`,
    };
  },
});
