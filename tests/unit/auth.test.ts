import { describe, it, expect, beforeEach } from 'vitest';
import { AllowlistService, resetAllowlistService } from '../../src/auth/allowlist';
import { type AppConfig } from '../../src/config/schema';

const mockConfig = (ids: string): AppConfig => ({
  NODE_ENV: 'test',
  PORT: 3001,
  LOG_LEVEL: 'silent',
  TELEGRAM_BOT_TOKEN: 'test:token',
  TELEGRAM_ALLOWED_USER_IDS: ids.split(',').filter(Boolean).map(Number),
  DATABASE_URL: 'file:./test.db',
  AI_PROVIDER: 'mock',
  APP_VERSION: '1.0.0-test',
  REDIS_URL: undefined,
  API_SECRET_KEY: undefined,
  AI_API_KEY: undefined,
  WEBHOOK_DOMAIN: undefined,
  WEBHOOK_SECRET: undefined,
});

describe('AllowlistService', () => {
  beforeEach(() => {
    resetAllowlistService();
  });

  it('allows a user whose ID is in the list', () => {
    const service = new AllowlistService(mockConfig('123456789,987654321'));
    expect(service.isAllowed(123456789)).toBe(true);
    expect(service.isAllowed(987654321)).toBe(true);
  });

  it('rejects a user whose ID is not in the list', () => {
    const service = new AllowlistService(mockConfig('123456789'));
    expect(service.isAllowed(999999999)).toBe(false);
  });

  it('handles string telegramId', () => {
    const service = new AllowlistService(mockConfig('123456789'));
    expect(service.isAllowed('123456789')).toBe(true);
    expect(service.isAllowed('999999999')).toBe(false);
  });

  it('handles invalid string telegramId', () => {
    const service = new AllowlistService(mockConfig('123456789'));
    expect(service.isAllowed('not-a-number')).toBe(false);
  });

  it('returns getAllowedIds correctly', () => {
    const service = new AllowlistService(mockConfig('111,222,333'));
    expect(service.getAllowedIds()).toEqual([111, 222, 333]);
  });

  it('handles empty list (edge case)', () => {
    // When called with an already-parsed empty array
    const service = new AllowlistService({
      ...mockConfig('123'),
      TELEGRAM_ALLOWED_USER_IDS: [],
    });
    expect(service.isAllowed(123)).toBe(false);
    expect(service.getAllowedIds()).toEqual([]);
  });
});
