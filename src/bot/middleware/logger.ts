import { type MiddlewareFn, type Context } from 'grammy';
import { createLogger } from '../../logger';
import { truncate } from '../../utils/format';

const log = createLogger('bot:updates');

export const updateLoggerMiddleware: MiddlewareFn<Context> = async (ctx, next) => {
  const correlationId = crypto.randomUUID();
  const userId = ctx.from?.id;
  const username = ctx.from?.username;
  const text = ctx.message?.text ?? ctx.callbackQuery?.data ?? '';
  const updateType = (ctx as Context & { updateType?: string }).updateType;

  log.info(
    {
      correlationId,
      userId,
      username,
      updateType,
      text: truncate(text, 100),
    },
    'Bot update received'
  );

  // Attach correlation ID to context for downstream use
  (ctx as Context & { correlationId: string }).correlationId = correlationId;

  const start = Date.now();
  await next();
  const ms = Date.now() - start;

  log.debug({ correlationId, ms }, 'Bot update processed');
};
