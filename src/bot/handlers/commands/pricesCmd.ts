import { type Context } from 'grammy';
import { addPriceWatch, listWatchers, removeWatcher } from '../../../prices/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleWatch(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const [symbol, thresholdStr, dir] = parts;
  const threshold = parseFloat(thresholdStr);

  if (!symbol || isNaN(threshold) || threshold <= 0) {
    await ctx.reply(
      '📈 <b>Price Alert</b>\n\nUsage: <code>/watch &lt;symbol&gt; &lt;price&gt; [above|below]</code>\n\nExamples:\n<code>/watch BTC 70000 above</code>\n<code>/watch ETH 3000 below</code>\n<code>/watch AAPL 200 above</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const direction = dir?.toLowerCase() === 'below' ? 'below' : 'above';
  const watcher = await addPriceWatch(symbol, threshold, direction, userId(ctx));
  await ctx.reply(
    `📊 <b>Watching ${watcher.symbol}</b>\nAlert when price goes <b>${direction}</b> $${threshold.toLocaleString()}`,
    { parse_mode: 'HTML' },
  );
}

export async function handleWatchlist(ctx: Context): Promise<void> {
  const watchers = await listWatchers(userId(ctx));
  if (watchers.length === 0) {
    await ctx.reply('📭 No price alerts.\n\n<code>/watch BTC 70000 above</code>', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📊 <b>Price Watchlist (${watchers.length})</b>\n`];
  for (const w of watchers) {
    const icon = w.enabled ? '✅' : '⏸️';
    const last = w.lastPrice ? `last: $${w.lastPrice.toLocaleString()}` : 'not checked yet';
    lines.push(`${icon} <b>${w.symbol}</b>  ${w.direction} $${w.threshold.toLocaleString()}  <i>${last}</i>`);
  }
  lines.push('\n<i>/unwatch &lt;symbol&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleUnwatch(ctx: Context): Promise<void> {
  const symbol = ctx.message?.text?.split(/\s+/)[1];
  if (!symbol) { await ctx.reply('Usage: <code>/unwatch &lt;symbol&gt;</code>', { parse_mode: 'HTML' }); return; }
  const ok = await removeWatcher(symbol, userId(ctx));
  await ctx.reply(ok ? `🗑️ Removed watcher: <b>${symbol.toUpperCase()}</b>` : `❌ Not found: <b>${symbol.toUpperCase()}</b>`, { parse_mode: 'HTML' });
}
