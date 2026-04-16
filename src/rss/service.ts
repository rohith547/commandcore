import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { notificationSender } from '../notifications/sender';

const log = createLogger('rss');

export interface RssFeedRecord {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastChecked: Date | null;
  createdAt: Date;
}

export async function addFeed(name: string, url: string): Promise<RssFeedRecord> {
  return prisma.rssFeed.create({ data: { name, url } }) as Promise<RssFeedRecord>;
}

export async function listFeeds(): Promise<RssFeedRecord[]> {
  return prisma.rssFeed.findMany({ orderBy: { name: 'asc' } }) as Promise<RssFeedRecord[]>;
}

export async function deleteFeed(name: string): Promise<boolean> {
  try {
    await prisma.rssFeed.delete({ where: { name } });
    return true;
  } catch {
    return false;
  }
}

export async function toggleFeed(name: string): Promise<RssFeedRecord | null> {
  const feed = await prisma.rssFeed.findUnique({ where: { name } });
  if (!feed) return null;
  return prisma.rssFeed.update({ where: { name }, data: { enabled: !feed.enabled } }) as Promise<RssFeedRecord>;
}

interface RssItem {
  title: string;
  link: string;
  pubDate: string;
}

async function fetchFeedItems(url: string, maxItems = 3): Promise<RssItem[]> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const xml = await res.text();

  const items: RssItem[] = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < maxItems) {
    const block = match[1];
    const title = block.match(/<title[^>]*><!\[CDATA\[(.*?)\]\]><\/title>|<title[^>]*>(.*?)<\/title>/s)?.[1] ?? block.match(/<title[^>]*>(.*?)<\/title>/s)?.[1] ?? '';
    const link = block.match(/<link[^>]*>(.*?)<\/link>/s)?.[1] ?? '';
    const pubDate = block.match(/<pubDate[^>]*>(.*?)<\/pubDate>/s)?.[1] ?? '';
    items.push({ title: title.trim(), link: link.trim(), pubDate: pubDate.trim() });
  }
  return items;
}

export async function checkFeeds(): Promise<void> {
  const feeds = await prisma.rssFeed.findMany({ where: { enabled: true } });
  for (const feed of feeds) {
    try {
      const items = await fetchFeedItems(feed.url);
      if (items.length === 0) continue;

      const lines = [`📰 <b>${feed.name}</b>\n`];
      for (const item of items) {
        lines.push(`• <a href="${item.link}">${item.title}</a>`);
      }
      await notificationSender.broadcast(lines.join('\n'), { parse_mode: 'HTML' });
      await prisma.rssFeed.update({ where: { id: feed.id }, data: { lastChecked: new Date() } });
    } catch (err) {
      log.warn({ err, feed: feed.name }, 'RSS fetch failed');
    }
  }
}

let rssInterval: ReturnType<typeof setInterval> | null = null;

export function startRssRunner(intervalMs = 3600000): void {
  // Run once after 10s, then every hour by default
  setTimeout(() => void checkFeeds(), 10000);
  rssInterval = setInterval(() => void checkFeeds(), intervalMs);
  log.info({ intervalMs }, 'RSS runner started');
}

export function stopRssRunner(): void {
  if (rssInterval) { clearInterval(rssInterval); rssInterval = null; }
}
