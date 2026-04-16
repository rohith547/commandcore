import { type MiddlewareFn, type Context } from 'grammy';
import { createLogger } from '../../logger';

const log = createLogger('bot:rate-limiter');

const WINDOW_MS = 60_000; // 1 minute
const MAX_COMMANDS = 10;

interface WindowEntry {
  count: number;
  windowStart: number;
}

const windows = new Map<number, WindowEntry>();

export const rateLimiterMiddleware: MiddlewareFn<Context> = async (ctx, next) => {
  const userId = ctx.from?.id;
  if (!userId) return next();

  const now = Date.now();
  const entry = windows.get(userId);

  if (!entry || now - entry.windowStart > WINDOW_MS) {
    windows.set(userId, { count: 1, windowStart: now });
    return next();
  }

  if (entry.count >= MAX_COMMANDS) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - entry.windowStart)) / 1000);
    log.warn({ userId, count: entry.count }, 'Rate limit exceeded');
    await ctx.reply(
      `⚠️ <b>Rate Limit Exceeded</b>\n\nToo many commands. Please wait <b>${retryAfter}s</b> before sending more.`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  entry.count += 1;
  return next();
};

// Cleanup old windows periodically
setInterval(() => {
  const now = Date.now();
  for (const [userId, entry] of windows.entries()) {
    if (now - entry.windowStart > WINDOW_MS * 2) windows.delete(userId);
  }
}, WINDOW_MS);
