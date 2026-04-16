import { z } from 'zod';
import { actionRegistry } from '../registry';
import { prisma } from '../../db/client';
import { truncate } from '../../utils/format';

const paramsSchema = z.object({
  limit: z.number().int().min(1).max(50).default(10),
});

actionRegistry.register({
  name: 'summarize_recent_failures',
  description: 'Summarize recently failed jobs',
  paramsSchema,
  handler: async (input) => {
    const params = input.params as z.infer<typeof paramsSchema>;

    const failedJobs = await prisma.job.findMany({
      where: { status: 'failed' },
      orderBy: { completedAt: 'desc' },
      take: params.limit,
      select: {
        id: true,
        actionType: true,
        errorMessage: true,
        completedAt: true,
        attempts: true,
      },
    });

    if (failedJobs.length === 0) {
      return {
        success: true,
        message: '✅ No failed jobs found.',
        summary: '✅ No failures',
      };
    }

    const lines = failedJobs.map(
      (j) =>
        `• <code>${j.id.slice(0, 8)}</code> [${j.actionType}] — ${truncate(j.errorMessage ?? 'Unknown error', 60)}`
    );

    const message = `❌ <b>${failedJobs.length} failed job(s):</b>\n${lines.join('\n')}`;

    return {
      success: true,
      message,
      data: { count: failedJobs.length, jobs: failedJobs },
      summary: `❌ ${failedJobs.length} recent failure(s)`,
    };
  },
});
