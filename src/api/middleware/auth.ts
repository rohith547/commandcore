import { type FastifyRequest, type FastifyReply } from 'fastify';
import { getConfig } from '../../config';
import { createLogger } from '../../logger';

const log = createLogger('api:auth');

export async function apiKeyAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const config = getConfig();

  if (!config.API_SECRET_KEY) {
    log.warn('API_SECRET_KEY not set — rejecting all API requests');
    reply.status(401).send({ error: 'Admin API is not enabled. Set API_SECRET_KEY to enable.' });
    return;
  }

  const providedKey = request.headers['x-api-key'];
  if (!providedKey || providedKey !== config.API_SECRET_KEY) {
    log.warn({ ip: request.ip }, 'Invalid API key attempt');
    reply.status(401).send({ error: 'Invalid or missing API key' });
    return;
  }
}
