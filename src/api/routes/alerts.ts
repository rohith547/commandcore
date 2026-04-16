import { type FastifyInstance } from 'fastify';
import { alertService } from '../../alerts/service';
import { apiKeyAuth } from '../middleware/auth';

export async function alertRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/alerts', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { limit = '20', unread } = request.query as Record<string, string>;
    const alerts = unread === 'true'
      ? await alertService.getUnread()
      : await alertService.list(parseInt(limit, 10) || 20);
    return reply.send({ alerts, count: alerts.length });
  });

  app.post('/api/alerts/:id/read', { preHandler: apiKeyAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await alertService.markRead(id);
    return reply.send({ success: true });
  });

  app.post('/api/alerts/read-all', { preHandler: apiKeyAuth }, async (_request, reply) => {
    await alertService.markAllRead();
    return reply.send({ success: true, message: 'All alerts marked as read' });
  });
}
