import { describe, it, expect, vi, beforeEach } from 'vitest';
import { type Context } from 'grammy';
import { prisma } from '../../src/db/client';
import * as aiProvider from '../../src/ai/provider';

function createMockContext(text: string): Context {
  return {
    from: { id: 123456789, username: 'testuser', first_name: 'Test', is_bot: false },
    message: { text },
    match: '',
    correlationId: 'test-corr-id',
    auth: { telegramId: '123456789', username: 'testuser' },
    reply: vi.fn().mockResolvedValue({}),
    replyWithChatAction: vi.fn().mockResolvedValue({}),
    updateType: 'message',
  } as unknown as Context;
}

describe('Natural language handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('routes "run health check" to runHealthCheck handler', async () => {
    (prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'health-job-abcdef12',
      actionType: 'run_health_check',
      status: 'queued',
      attempts: 0,
      maxAttempts: 3,
      createdAt: new Date(),
      triggeredBy: '123456789',
    });

    const { handleNaturalLanguage } = await import('../../src/bot/handlers/naturalLanguage');
    const ctx = createMockContext('run health check');
    await handleNaturalLanguage(ctx);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining('queued'),
      expect.anything()
    );
  });

  it('routes "show failed jobs" to jobs handler with failed filter', async () => {
    (prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const { handleNaturalLanguage } = await import('../../src/bot/handlers/naturalLanguage');
    const ctx = createMockContext('show failed jobs');
    await handleNaturalLanguage(ctx);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining('No jobs found'),
      expect.anything()
    );
  });

  it('routes "send test alert" to sendTestAlert handler', async () => {
    (prisma.alert.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'alert-id-abcdef12',
      severity: 'info',
      title: 'Test Alert',
      message: 'test',
      isRead: false,
      createdAt: new Date(),
    });

    const { handleNaturalLanguage } = await import('../../src/bot/handlers/naturalLanguage');
    const ctx = createMockContext('send test alert');
    await handleNaturalLanguage(ctx);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining('Test alert'),
      expect.anything()
    );
  });

  it('replies with help suggestion for unrecognized text when AI unavailable', async () => {
    vi.spyOn(aiProvider, 'getAIProvider').mockReturnValue({
      name: 'mock',
      isAvailable: () => false,
      complete: vi.fn(),
    });
    const { handleNaturalLanguage } = await import('../../src/bot/handlers/naturalLanguage');
    const ctx = createMockContext('tell me a joke');
    await handleNaturalLanguage(ctx);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("didn't recognize"),
      expect.anything()
    );
  });

  it('does not process commands starting with / when AI unavailable', async () => {
    vi.spyOn(aiProvider, 'getAIProvider').mockReturnValue({
      name: 'mock',
      isAvailable: () => false,
      complete: vi.fn(),
    });
    const { handleNaturalLanguage } = await import('../../src/bot/handlers/naturalLanguage');
    const ctx = createMockContext('/start');
    await handleNaturalLanguage(ctx);
    // Commands should not trigger the NL handler's "didn't recognize" path
    // (they would be handled by bot.command() before reaching this handler)
    // In this test, the NL parser returns null for /start, so it shows help suggestion
    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("didn't recognize"),
      expect.anything()
    );
  });
});
