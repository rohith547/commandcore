import { type FastifyInstance } from 'fastify';
import { prisma } from '../../db/client';

const START_TIME = Date.now();

function gauge(name: string, value: number, help: string, labels?: Record<string, string>): string {
  const labelStr = labels
    ? `{${Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(',')}}`
    : '';
  return `# HELP ${name} ${help}\n# TYPE ${name} gauge\n${name}${labelStr} ${value}\n`;
}

export async function metricsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/metrics', async (_request, reply) => {
    const [jobCounts, alertCounts, taskCounts] = await Promise.allSettled([
      prisma.job.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.alert.aggregate({ _count: { _all: true }, where: {} }),
      prisma.task.aggregate({ _count: { _all: true }, where: { status: 'pending' } }),
    ]);

    const lines: string[] = [];

    // Job counts by status
    if (jobCounts.status === 'fulfilled') {
      lines.push('# HELP commandcore_jobs_total Total jobs by status');
      lines.push('# TYPE commandcore_jobs_total gauge');
      for (const row of jobCounts.value) {
        lines.push(`commandcore_jobs_total{status="${row.status}"} ${row._count._all}`);
      }
      lines.push('');
    }

    // Alert counts
    if (alertCounts.status === 'fulfilled') {
      lines.push(gauge('commandcore_alerts_total', alertCounts.value._count._all, 'Total alerts'));
    }

    // Unread alerts
    const unreadCount = await prisma.alert.count({ where: { isRead: false } }).catch(() => 0);
    lines.push(gauge('commandcore_alerts_unread', unreadCount, 'Unread alerts'));

    // Pending tasks
    if (taskCounts.status === 'fulfilled') {
      lines.push(gauge('commandcore_tasks_pending', taskCounts.value._count._all, 'Pending tasks'));
    }

    // Process metrics
    const mem = process.memoryUsage();
    lines.push(gauge('commandcore_heap_used_bytes', mem.heapUsed, 'Heap memory used in bytes'));
    lines.push(gauge('commandcore_heap_total_bytes', mem.heapTotal, 'Total heap memory in bytes'));
    lines.push(gauge('commandcore_rss_bytes', mem.rss, 'Resident set size in bytes'));
    lines.push(gauge('commandcore_uptime_seconds', Math.floor((Date.now() - START_TIME) / 1000), 'Process uptime in seconds'));

    void reply.header('Content-Type', 'text/plain; version=0.0.4').send(lines.join('\n'));
  });
}
