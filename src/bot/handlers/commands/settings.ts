import { type Context } from 'grammy';
import { getConfig } from '../../../config';
import { actionRegistry } from '../../../actions/registry';
import { prisma } from '../../../db/client';
import { escapeHtml } from '../../../utils/format';

export async function handleSettings(ctx: Context): Promise<void> {
  const config = getConfig();

  const actions = actionRegistry.getAll().map((a) => `  • ${a.name} — ${a.description}`).join('\n');

  let flags = '';
  try {
    const featureFlags = await prisma.featureFlag.findMany();
    flags = featureFlags.length > 0
      ? featureFlags.map((f) => `  • ${f.name}: ${f.enabled ? '✅ enabled' : '❌ disabled'}`).join('\n')
      : '  No feature flags configured';
  } catch {
    flags = '  Unable to load feature flags';
  }

  const message =
    `<b>⚙️ CommandCore Settings</b>\n\n` +
    `<b>Environment:</b> ${escapeHtml(config.NODE_ENV)}\n` +
    `<b>Log Level:</b> ${escapeHtml(config.LOG_LEVEL)}\n` +
    `<b>AI Provider:</b> ${escapeHtml(config.AI_PROVIDER)}\n` +
    `<b>Version:</b> ${escapeHtml(config.APP_VERSION)}\n` +
    `<b>API Server:</b> ${config.PORT}\n` +
    `<b>Admin API:</b> ${config.API_SECRET_KEY ? '🔒 enabled' : '⚠️ disabled'}\n\n` +
    `<b>Registered Actions (${actionRegistry.getAll().length}):</b>\n${actions}\n\n` +
    `<b>Feature Flags:</b>\n${flags}`;

  await ctx.reply(message, { parse_mode: 'HTML' });
}
