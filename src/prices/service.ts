import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { notificationSender } from '../notifications/sender';

const log = createLogger('price-watcher');

export interface PriceWatcherRecord {
  id: string;
  symbol: string;
  threshold: number;
  direction: string;
  enabled: boolean;
  lastPrice: number | null;
  userId: string;
  createdAt: Date;
}

export async function addPriceWatch(symbol: string, threshold: number, direction: 'above' | 'below', userId: string): Promise<PriceWatcherRecord> {
  return prisma.priceWatcher.upsert({
    where: { symbol_userId: { symbol: symbol.toUpperCase(), userId } },
    create: { symbol: symbol.toUpperCase(), threshold, direction, userId },
    update: { threshold, direction, enabled: true },
  }) as Promise<PriceWatcherRecord>;
}

export async function listWatchers(userId: string): Promise<PriceWatcherRecord[]> {
  return prisma.priceWatcher.findMany({ where: { userId }, orderBy: { symbol: 'asc' } }) as Promise<PriceWatcherRecord[]>;
}

export async function removeWatcher(symbol: string, userId: string): Promise<boolean> {
  try {
    await prisma.priceWatcher.delete({ where: { symbol_userId: { symbol: symbol.toUpperCase(), userId } } });
    return true;
  } catch {
    return false;
  }
}

async function fetchPrice(symbol: string): Promise<number | null> {
  try {
    // Try CoinGecko for crypto first (free, no key)
    const cryptoMap: Record<string, string> = {
      BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin',
      DOGE: 'dogecoin', ADA: 'cardano', XRP: 'ripple', AVAX: 'avalanche-2',
    };
    const coinId = cryptoMap[symbol.toUpperCase()];
    if (coinId) {
      const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`, {
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json() as Record<string, Record<string, number>>;
      return data[coinId]?.usd ?? null;
    }

    // Try Yahoo Finance for stocks (unofficial)
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const data = await res.json() as { chart?: { result?: Array<{ meta?: { regularMarketPrice?: number } }> } };
    return data.chart?.result?.[0]?.meta?.regularMarketPrice ?? null;
  } catch {
    return null;
  }
}

export async function checkPrices(): Promise<void> {
  const watchers = await prisma.priceWatcher.findMany({ where: { enabled: true } });
  for (const w of watchers) {
    const price = await fetchPrice(w.symbol);
    if (price === null) continue;

    await prisma.priceWatcher.update({ where: { id: w.id }, data: { lastPrice: price } });

    const triggered = w.direction === 'above' ? price >= w.threshold : price <= w.threshold;
    if (triggered) {
      const icon = w.direction === 'above' ? '📈' : '📉';
      await notificationSender.broadcast(
        `${icon} <b>Price Alert: ${w.symbol}</b>\nCurrent: <b>$${price.toLocaleString()}</b>\nTrigger: ${w.direction} $${w.threshold.toLocaleString()}`,
        { parse_mode: 'HTML' },
      );
      // Disable after firing to avoid spam
      await prisma.priceWatcher.update({ where: { id: w.id }, data: { enabled: false } });
    }
  }
}

let priceInterval: ReturnType<typeof setInterval> | null = null;

export function startPriceWatcher(intervalMs = 300000): void {
  priceInterval = setInterval(() => void checkPrices(), intervalMs);
  log.info({ intervalMs }, 'Price watcher started');
}

export function stopPriceWatcher(): void {
  if (priceInterval) { clearInterval(priceInterval); priceInterval = null; }
}
