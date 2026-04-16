const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface IdempotencyEntry {
  result: unknown;
  expiresAt: number;
}

const store = new Map<string, IdempotencyEntry>();

export function checkIdempotency(key: string): { exists: boolean; result?: unknown } {
  const entry = store.get(key);
  if (!entry) return { exists: false };
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return { exists: false };
  }
  return { exists: true, result: entry.result };
}

export function storeIdempotency(key: string, result: unknown, ttlMs = DEFAULT_TTL_MS): void {
  store.set(key, { result, expiresAt: Date.now() + ttlMs });
}

export function clearExpiredKeys(): void {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now > entry.expiresAt) store.delete(key);
  }
}

export function clearIdempotencyStore(): void {
  store.clear();
}

export function getStoreSize(): number {
  return store.size;
}
