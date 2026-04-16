import Fastify, { type FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import rawBody from 'fastify-raw-body';
import { createLogger } from '../logger';
import { healthRoutes } from './routes/health';
import { jobRoutes } from './routes/jobs';
import { alertRoutes } from './routes/alerts';
import { metricsRoutes } from './routes/metrics';
import { webhookRoutes } from './routes/webhooks';
import { dashboardRoutes } from './routes/dashboard';
import { type AppConfig } from '../config/schema';

const log = createLogger('api');

export function createServer(config: AppConfig): FastifyInstance {
  const app = Fastify({
    logger: config.NODE_ENV !== 'test' && config.LOG_LEVEL !== 'silent'
      ? { level: config.LOG_LEVEL }
      : false,
    trustProxy: true,
  });

  // Raw body capture (needed for GitHub webhook HMAC verification)
  void app.register(rawBody, { field: 'rawBody', global: false, encoding: 'utf8', runFirst: true });

  // Security headers
  void app.register(helmet, {
    contentSecurityPolicy: false, // disable for API
  });

  // Rate limiting
  void app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    errorResponseBuilder: () => ({
      error: 'Too many requests',
      statusCode: 429,
    }),
  });

  // Routes
  void app.register(healthRoutes);
  void app.register(jobRoutes);
  void app.register(alertRoutes);
  void app.register(metricsRoutes);
  void app.register(webhookRoutes);
  void app.register(dashboardRoutes);

  // Global error handler
  app.setErrorHandler((error, _request, reply) => {
    log.error({ err: error.message, statusCode: error.statusCode }, 'API error');
    const statusCode = error.statusCode ?? 500;
    const message = statusCode < 500 ? error.message : 'Internal server error';
    void reply.status(statusCode).send({ error: message });
  });

  // 404 handler
  app.setNotFoundHandler((_request, reply) => {
    void reply.status(404).send({ error: 'Route not found' });
  });

  return app;
}

export async function startServer(app: FastifyInstance, config: AppConfig): Promise<void> {
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
  log.info({ port: config.PORT }, 'HTTP server listening');
}

export async function stopServer(app: FastifyInstance): Promise<void> {
  await app.close();
  log.info('HTTP server closed');
}
