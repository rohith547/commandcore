import { type FastifyInstance } from 'fastify';
import { healthChecker } from '../../health/checker';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async (_request, reply) => {
    const health = await healthChecker.check();
    const statusCode = health.status === 'unhealthy' ? 503 : 200;
    return reply.status(statusCode).send(health);
  });

  app.get('/ready', async (_request, reply) => {
    const ready = await healthChecker.isReady();
    if (ready) {
      return reply.status(200).send({ ready: true });
    }
    return reply.status(503).send({ ready: false, message: 'Service not ready' });
  });
}
