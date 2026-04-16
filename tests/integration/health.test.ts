import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HealthChecker } from '../../src/health/checker';

describe('HealthChecker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns healthy when all checks pass', async () => {
    const checker = new HealthChecker('1.0.0', 'test');
    const result = await checker.check();

    expect(result.status).toBe('healthy');
    expect(result.version).toBe('1.0.0');
    expect(result.environment).toBe('test');
    expect(result.uptime).toBeGreaterThanOrEqual(0);
    expect(result.checks).toBeInstanceOf(Array);
    expect(result.checks.length).toBeGreaterThan(0);
  });

  it('includes database check', async () => {
    const checker = new HealthChecker('1.0.0', 'test');
    const result = await checker.check();
    const dbCheck = result.checks.find((c) => c.name === 'database');
    expect(dbCheck).toBeDefined();
  });

  it('includes memory check', async () => {
    const checker = new HealthChecker('1.0.0', 'test');
    const result = await checker.check();
    const memCheck = result.checks.find((c) => c.name === 'memory');
    expect(memCheck).toBeDefined();
    expect(memCheck!.status).toBe('ok');
  });

  it('returns unhealthy when DB fails', async () => {
    const { checkDbHealth } = await import('../../src/db/client');
    vi.mocked(checkDbHealth).mockResolvedValueOnce(false);

    const checker = new HealthChecker('1.0.0', 'test');
    const result = await checker.check();

    expect(result.status).toBe('unhealthy');
    const dbCheck = result.checks.find((c) => c.name === 'database');
    expect(dbCheck!.status).toBe('fail');
  });

  it('isReady returns true when DB is available', async () => {
    const checker = new HealthChecker();
    const ready = await checker.isReady();
    expect(ready).toBe(true);
  });

  it('isReady returns false when DB is not available', async () => {
    const { checkDbHealth } = await import('../../src/db/client');
    vi.mocked(checkDbHealth).mockResolvedValueOnce(false);

    const checker = new HealthChecker();
    const ready = await checker.isReady();
    expect(ready).toBe(false);
  });
});
