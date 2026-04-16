import { describe, it, expect, vi } from 'vitest';
import { loadConfig } from '../../src/config/schema';

describe('config schema', () => {
  it('loads valid configuration', () => {
    const config = loadConfig();
    expect(config.TELEGRAM_BOT_TOKEN).toBeTruthy();
    expect(config.TELEGRAM_ALLOWED_USER_IDS).toEqual([123456789, 987654321]);
    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(3001);
    expect(config.AI_PROVIDER).toBe('mock');
  });

  it('throws on missing TELEGRAM_BOT_TOKEN', () => {
    const original = process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_BOT_TOKEN = '';
    expect(() => loadConfig()).toThrow('Invalid configuration');
    process.env.TELEGRAM_BOT_TOKEN = original;
  });

  it('parses PORT as number', () => {
    const config = loadConfig();
    expect(typeof config.PORT).toBe('number');
  });

  it('parses TELEGRAM_ALLOWED_USER_IDS as number array', () => {
    const config = loadConfig();
    expect(Array.isArray(config.TELEGRAM_ALLOWED_USER_IDS)).toBe(true);
    config.TELEGRAM_ALLOWED_USER_IDS.forEach((id) => expect(typeof id).toBe('number'));
  });

  it('uses defaults for optional fields', () => {
    const config = loadConfig();
    expect(config.APP_VERSION).toBeDefined();
    expect(config.AI_PROVIDER).toBe('mock');
  });
});
