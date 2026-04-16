import { type FastifyInstance } from 'fastify';
import { jobService } from '../../jobs/service';
import { apiKeyAuth } from '../middleware/auth';
import { type JobStatus } from '../../jobs/types';

const VALID_STATUSES: JobStatus[] = ['queued', 'running', 'success', 'failed', 'cancelled'];

export async function jobRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/jobs', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { status, limit = '20', offset = '0' } = request.query as Record<string, string>;

    if (status && !VALID_STATUSES.includes(status as JobStatus)) {
      return reply.status(400).send({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    }

    const jobs = await jobService.listJobs({
      status: status as JobStatus | undefined,
      limit: Math.min(parseInt(limit, 10) || 20, 100),
      offset: parseInt(offset, 10) || 0,
    });

    return reply.send({ jobs, count: jobs.length });
  });

  app.get('/api/jobs/:id', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = await jobService.getJob(id);
    if (!job) return reply.status(404).send({ error: 'Job not found' });
    return reply.send({ job });
  });

  app.post('/api/jobs/:id/cancel', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const cancelled = await jobService.cancelJob(id);
    if (!cancelled) {
      return reply.status(409).send({ error: 'Job not found or cannot be cancelled' });
    }
    return reply.send({ success: true, message: `Job ${id} cancelled` });
  });

  app.post('/api/jobs/:id/retry', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const newJob = await jobService.retryDeadJob(id, 'api');
    if (!newJob) {
      return reply.status(404).send({ error: 'Job not found or not in dead state' });
    }
    return reply.send({ success: true, job: newJob });
  });
}
