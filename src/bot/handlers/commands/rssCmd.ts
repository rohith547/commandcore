import { type Context } from 'grammy';
import { addFeed, listFeeds, deleteFeed, toggleFeed } from '../../../rss/service';

export async function handleFeeds(ctx: Context): Promise<void> {
  const feeds = await listFeeds();
  if (feeds.length === 0) {
    await ctx.reply('📭 No RSS feeds.\n\n<code>/addfeed HN https://news.ycombinator.com/rss</code>', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📰 <b>RSS Feeds (${feeds.length})</b>\n`];
  for (const f of feeds) {
    const icon = f.enabled ? '✅' : '⏸️';
    const last = f.lastChecked ? `checked ${timeAgo(f.lastChecked)}` : 'not yet checked';
    lines.push(`${icon} <b>${f.name}</b>\n   <code>${f.url}</code>  <i>${last}</i>`);
  }
  lines.push('\n<i>/delfeed &lt;name&gt; · /togglefeed &lt;name&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleAddFeed(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const [name, url] = parts;
  if (!name || !url || !url.startsWith('http')) {
    await ctx.reply(
      '📰 <b>Add RSS Feed</b>\n\nUsage: <code>/addfeed &lt;name&gt; &lt;url&gt;</code>\n\nExamples:\n<code>/addfeed HN https://news.ycombinator.com/rss</code>\n<code>/addfeed BBC https://feeds.bbci.co.uk/news/rss.xml</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }
  const feed = await addFeed(name, url);
  await ctx.reply(`✅ Added: <b>${feed.name}</b>\n<code>${feed.url}</code>`, { parse_mode: 'HTML' });
}

export async function handleDelFeed(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) { await ctx.reply('Usage: <code>/delfeed &lt;name&gt;</code>', { parse_mode: 'HTML' }); return; }
  const ok = await deleteFeed(name);
  await ctx.reply(ok ? `🗑️ Deleted feed: <b>${name}</b>` : `❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' });
}

export async function handleToggleFeed(ctx: Context): Promise<void> {
  const name = ctx.message?.text?.split(/\s+/)[1];
  if (!name) { await ctx.reply('Usage: <code>/togglefeed &lt;name&gt;</code>', { parse_mode: 'HTML' }); return; }
  const f = await toggleFeed(name);
  if (!f) { await ctx.reply(`❌ Not found: <b>${name}</b>`, { parse_mode: 'HTML' }); return; }
  await ctx.reply(`${f.enabled ? '✅ Enabled' : '⏸️ Paused'} feed: <b>${name}</b>`, { parse_mode: 'HTML' });
}

function timeAgo(date: Date): string {
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}
