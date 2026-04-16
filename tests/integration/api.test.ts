import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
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

// Mock config singleton — must inline values due to vi.mock hoisting
vi.mock('../../src/config', () => ({
  getConfig: () => ({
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
  }),
  config: {
    NODE_ENV: 'test',
    PORT: 3001,
    LOG_LEVEL: 'silent',
    TELEGRAM_BOT_TOKEN: 'test:token',
    TELEGRAM_ALLOWED_USER_IDS: [123456789],
    DATABASE_URL: 'file:./test.db',
    AI_PROVIDER: 'mock',
    APP_VERSION: '1.0.0-test',
    API_SECRET_KEY: 'test-secret-key-abc123',
  },
  isTesting: () => true,
}));

let app: FastifyInstance;

beforeEach(async () => {
  app = createServer(testConfig);
  await app.ready();
  vi.clearAllMocks();
});

afterAll(async () => {
  await app.close();
});

describe('GET /health', () => {
  it('returns 200 without API key (public endpoint)', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty('status');
    expect(body).toHaveProperty('uptime');
  });
});

describe('GET /ready', () => {
  it('returns 200 when ready', async () => {
    const res = await app.inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(200);
  });
});

describe('GET /api/jobs', () => {
  it('returns 401 without API key', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/jobs' });
    expect(res.statusCode).toBe(401);
  });

  it('returns 200 with valid API key', async () => {
    (prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const res = await app.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty('jobs');
    expect(body.jobs).toBeInstanceOf(Array);
  });

  it('returns 400 for invalid status filter', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/jobs?status=invalid',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('GET /api/jobs/:id', () => {
  it('returns 404 for unknown job', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const res = await app.inject({
      method: 'GET',
      url: '/api/jobs/nonexistent-id',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns job data when found', async () => {
    const mockJob = {
      id: 'test-job-id',
      actionType: 'run_health_check',
      status: 'success',
      attempts: 1,
      maxAttempts: 3,
      createdAt: new Date(),
      triggeredBy: '123456789',
    };
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockJob);

    const res = await app.inject({
      method: 'GET',
      url: '/api/jobs/test-job-id',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('GET /api/alerts', () => {
  it('returns 401 without API key', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/alerts' });
    expect(res.statusCode).toBe(401);
  });

  it('returns alerts list with API key', async () => {
    (prisma.alert.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const res = await app.inject({
      method: 'GET',
      url: '/api/alerts',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('POST /api/alerts/read-all', () => {
  it('marks all alerts as read', async () => {
    (prisma.alert.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 2 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/alerts/read-all',
      headers: { 'x-api-key': 'test-secret-key-abc123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
  });
});
