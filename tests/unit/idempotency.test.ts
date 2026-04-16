import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  checkIdempotency,
  storeIdempotency,
  clearExpiredKeys,
  clearIdempotencyStore,
} from '../../src/utils/idempotency';

describe('idempotency store', () => {
  beforeEach(() => {
    clearIdempotencyStore();
  });

  it('returns exists=false for a new key', () => {
    expect(checkIdempotency('new-key')).toEqual({ exists: false });
  });

  it('stores and retrieves a result', () => {
    storeIdempotency('key1', { data: 'hello' });
    const check = checkIdempotency('key1');
    expect(check.exists).toBe(true);
    expect(check.result).toEqual({ data: 'hello' });
  });

  it('different keys do not interfere', () => {
    storeIdempotency('keyA', 'resultA');
    storeIdempotency('keyB', 'resultB');
    expect(checkIdempotency('keyA').result).toBe('resultA');
    expect(checkIdempotency('keyB').result).toBe('resultB');
  });

  it('expired keys are removed on check', () => {
    storeIdempotency('expiring', 'value', 1); // 1ms TTL
    return new Promise((resolve) =>
      setTimeout(() => {
        const check = checkIdempotency('expiring');
        expect(check.exists).toBe(false);
        resolve(undefined);
      }, 10)
    );
  });

  it('clearExpiredKeys removes old entries', () => {
    storeIdempotency('old', 'value', 1);
    return new Promise((resolve) =>
      setTimeout(() => {
        clearExpiredKeys();
        // After clearing, the key should be gone
        expect(checkIdempotency('old').exists).toBe(false);
        resolve(undefined);
      }, 10)
    );
  });
});
