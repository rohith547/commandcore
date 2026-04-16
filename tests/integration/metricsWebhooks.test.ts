import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { type FastifyInstance } from 'fastify';
import { createServer } from '../../src/api/server';
import { type AppConfig } from '../../src/config/schema';
import { prisma } from '../../src/db/client';

const testConfig: AppConfig = {
  NODE_ENV: 'test',
  PORT: 3001,
  LOG_LEVEL: 'silent',
  TELEGRAM_BOT_TOKEN: 'test:token',
  TELEGRAM_ALLOWED_USER_IDS: [123456789],
  DATABASE_URL: 'file:./test.db',
  AI_PROVIDER: 'mock',
  APP_VERSION: '1.0.0-test',
  REDIS_URL: undefined,
  API_SECRET_KEY: 'test-secret-key-abc123',
  AI_API_KEY: undefined,
  WEBHOOK_DOMAIN: undefined,
  WEBHOOK_SECRET: undefined,
};

describe('Metrics & Webhooks routes', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Mock alert.create to return a valid alert object
    (prisma.alert.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'alert-123',
      severity: 'info',
      title: 'Test',
      message: 'test',
      source: 'webhook:generic',
      isRead: false,
      createdAt: new Date(),
      readAt: null,
      jobId: null,
    });
    // Mock webhookEvent.create
    (prisma.webhookEvent.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'ev-1',
      source: 'generic',
      eventType: 'generic',
      payloadJson: '{}',
      processed: true,
      createdAt: new Date(),
    });
    // Mock alertRule.findMany (for evaluateRules called inside alertService.create)
    (prisma.alertRule.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    // Mock job.create for github push triggering health check
    (prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'job-1',
      actionType: 'run_health_check',
      status: 'queued',
      attempts: 0,
      maxAttempts: 3,
      createdAt: new Date(),
      triggeredBy: 'github-push',
    });
    // Mock job.create for metrics
    (prisma.job.groupBy as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    (prisma.alert.aggregate as ReturnType<typeof vi.fn>).mockResolvedValue({ _count: { _all: 0 } });
    (prisma.alert.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);
    (prisma.task.aggregate as ReturnType<typeof vi.fn>).mockResolvedValue({ _count: { _all: 0 } });

    app = createServer(testConfig);
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('GET /metrics', () => {
    it('returns 200 with Prometheus text format', async () => {
      const response = await app.inject({ method: 'GET', url: '/metrics' });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
      expect(response.body).toContain('commandcore_uptime_seconds');
      expect(response.body).toContain('commandcore_heap_used_bytes');
    });

    it('includes job metrics in output', async () => {
      const response = await app.inject({ method: 'GET', url: '/metrics' });
      expect(response.body).toContain('commandcore_alerts_unread');
    });
  });

  describe('POST /webhooks/:source', () => {
    it('returns 200 for a generic webhook', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/webhooks/generic',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event: 'test', data: { value: 42 } }),
      });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ ok: true });
    });

    it('returns 200 for a GitHub push webhook without secret configured', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/webhooks/github',
        headers: {
          'content-type': 'application/json',
          'x-github-event': 'push',
        },
        body: JSON.stringify({
          ref: 'refs/heads/main',
          repository: { full_name: 'user/repo' },
          head_commit: { message: 'fix: typo', author: { name: 'Alice' } },
        }),
      });
      expect(response.statusCode).toBe(200);
    });
  });

  describe('GET /webhooks', () => {
    it('returns list of webhook events', async () => {
      const response = await app.inject({ method: 'GET', url: '/webhooks' });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body) as { events: unknown[] };
      expect(Array.isArray(body.events)).toBe(true);
    });
  });
});
