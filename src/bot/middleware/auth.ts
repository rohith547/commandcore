import { type MiddlewareFn, type Context } from 'grammy';
import { getAllowlistService } from '../../auth/allowlist';
import { prisma } from '../../db/client';
import { createLogger } from '../../logger';
import { escapeHtml } from '../../utils/format';

const log = createLogger('bot:auth');

export const authMiddleware: MiddlewareFn<Context> = async (ctx, next) => {
  const telegramId = ctx.from?.id;
  const username = ctx.from?.username;

  if (!telegramId) {
    log.warn('Update received without user context');
    return;
  }

  const allowlist = getAllowlistService();
  const isAuthorized = allowlist.isAllowed(telegramId);

  // Always audit the command
  const rawText = ctx.message?.text ?? ctx.callbackQuery?.data ?? '';
  const command = rawText.split(' ')[0] ?? '';

  try {
    await prisma.commandAudit.create({
      data: {
        telegramId: String(telegramId),
        username: username ?? null,
        command,
        rawInput: rawText.slice(0, 500),
        wasAuthorized: isAuthorized,
      },
    });
  } catch (err) {
    log.error({ err }, 'Failed to write command audit');
  }

  if (!isAuthorized) {
    allowlist.logUnauthorizedAttempt(telegramId, username);
    await ctx.reply(
      `🚫 <b>Unauthorized</b>\n\nThis is a private bot. Your request has been logged.`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  // Attach auth context for downstream handlers
  (ctx as Context & { auth: { telegramId: string; username?: string } }).auth = {
    telegramId: String(telegramId),
    username,
  };

  return next();
};

export function getCallerInfo(ctx: Context): { telegramId: string; username?: string } {
  return {
    telegramId: String(ctx.from?.id ?? 'unknown'),
    username: ctx.from?.username,
  };
}
