import { type Context } from 'grammy';

export async function handleStart(ctx: Context): Promise<void> {
  const name = ctx.from?.first_name ?? 'there';
  await ctx.reply(
    `👋 <b>Welcome to CommandCore, ${name}!</b>\n\n` +
    `Your personal AI control center is online.\n\n` +
    `<b>Quick Start:</b>\n` +
    `• /help — see all available commands\n` +
    `• /status — system overview\n` +
    `• /health — check system health\n` +
    `• /jobs — view recent jobs\n\n` +
    `<i>This is a private bot. All activity is logged.</i>`,
    { parse_mode: 'HTML' }
  );
}
