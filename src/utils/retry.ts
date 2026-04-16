import { createLogger } from '../logger';

const log = createLogger('retry');

export interface RetryOptions {
  maxAttempts: number;
  delayMs: number;
  backoffFactor?: number;
  onError?: (err: unknown, attempt: number) => void;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const { maxAttempts, delayMs, backoffFactor = 2, onError } = options;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      onError?.(err, attempt);

      if (attempt < maxAttempts) {
        const delay = delayMs * Math.pow(backoffFactor, attempt - 1);
        log.warn({ attempt, maxAttempts, delayMs: delay }, 'Retrying after error');
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
