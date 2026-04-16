import { type Context } from 'grammy';
import { checkNow, formatAppStatus } from '../../../monitor/watcher';
import { createLogger } from '../../../logger';

const log = createLogger('bot:appstatus');

const CHECK_INTERVAL_MS = parseInt(process.env.MONITOR_INTERVAL_MS ?? '3600000', 10);

export async function handleAppStatus(ctx: Context): Promise<void> {
  await ctx.reply('🔍 Checking Pi apps...', { parse_mode: 'HTML' });

  try {
    const apps = await checkNow();
    const allOnline = apps.every((a) => a.status === 'online');
    const downCount = apps.filter((a) => a.status !== 'online').length;

    const header = allOnline
      ? `✅ <b>All Pi apps are running</b>`
      : `⚠️ <b>${downCount} app(s) need attention</b>`;

    const intervalMins = Math.round(CHECK_INTERVAL_MS / 60000);
    const footer = `\n<i>Auto-checks every ${intervalMins >= 60 ? `${intervalMins / 60}h` : `${intervalMins}m`} · alerts sent on change</i>`;

    await ctx.reply(
      `${header}\n\n${formatAppStatus(apps)}${footer}`,
      { parse_mode: 'HTML' }
    );

    log.info({ total: apps.length, down: downCount }, 'App status check complete');
  } catch (err) {
    log.error({ err }, 'appstatus command failed');
    await ctx.reply('❌ Failed to check app status. Is this running on the Pi?', { parse_mode: 'HTML' });
  }
}
