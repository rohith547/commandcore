import { describe, it, expect, vi, beforeEach } from 'vitest';
import { type Context } from 'grammy';
import { prisma } from '../../src/db/client';

// Helper to create a mock grammY context
function createMockContext(overrides: Partial<{
  userId: number;
  username: string;
  text: string;
  match: string;
}> = {}): Context {
  const { userId = 123456789, username = 'testuser', text = '', match = '' } = overrides;

  const ctx = {
    from: { id: userId, username, first_name: 'Test', is_bot: false },
    message: { text },
    match,
    correlationId: 'test-correlation-id',
    auth: { telegramId: String(userId), username },
    reply: vi.fn().mockResolvedValue({}),
    updateType: 'message',
    callbackQuery: undefined,
  } as unknown as Context;

  return ctx;
}

describe('Bot command handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('/start handler', () => {
    it('sends a welcome message', async () => {
      const { handleStart } = await import('../../src/bot/handlers/commands/start');
      const ctx = createMockContext({ username: 'alice' });
      await handleStart(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('Welcome to CommandCore'),
        expect.objectContaining({ parse_mode: 'HTML' })
      );
    });
  });

  describe('/help handler', () => {
    it('lists available commands', async () => {
      const { handleHelp } = await import('../../src/bot/handlers/commands/help');
      const ctx = createMockContext();
      await handleHelp(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('/health'),
        expect.objectContaining({ parse_mode: 'HTML' })
      );
    });
  });

  describe('/health handler', () => {
    it('replies with health status', async () => {
      const { handleHealth } = await import('../../src/bot/handlers/commands/health');
      const ctx = createMockContext();
      await handleHealth(ctx);
      expect(ctx.reply).toHaveBeenCalledTimes(2); // "Checking..." + result
    });
  });

  describe('/job handler', () => {
    it('returns error when no ID provided', async () => {
      const { handleJob } = await import('../../src/bot/handlers/commands/job');
      const ctx = createMockContext({ match: '' });
      await handleJob(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('Usage'),
        expect.anything()
      );
    });

    it('returns not found for unknown job', async () => {
      (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const { handleJob } = await import('../../src/bot/handlers/commands/job');
      const ctx = createMockContext({ match: 'abc12345' });
      await handleJob(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('not found'),
        expect.anything()
      );
    });

    it('returns job details when found', async () => {
      const mockJob = {
        id: 'abc12345-full-id',
        actionType: 'run_health_check',
        status: 'success',
        attempts: 1,
        maxAttempts: 3,
        createdAt: new Date(),
        triggeredBy: '123456789',
        output: '{"success":true}',
      };
      (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockJob);

      const { handleJob } = await import('../../src/bot/handlers/commands/job');
      const ctx = createMockContext({ match: 'abc12345-full-id' });
      await handleJob(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('run_health_check'),
        expect.anything()
      );
    });
  });

  describe('/cancel_job handler', () => {
    it('returns error when no ID provided', async () => {
      const { handleCancelJob } = await import('../../src/bot/handlers/commands/cancelJob');
      const ctx = createMockContext({ match: '' });
      await handleCancelJob(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('Usage'),
        expect.anything()
      );
    });

    it('confirms successful cancellation', async () => {
      (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-to-cancel', status: 'queued', actionType: 'run_health_check',
        attempts: 0, maxAttempts: 3, createdAt: new Date(), triggeredBy: '123',
      });
      (prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({});

      const { handleCancelJob } = await import('../../src/bot/handlers/commands/cancelJob');
      const ctx = createMockContext({ match: 'job-to-cancel' });
      await handleCancelJob(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('cancelled'),
        expect.anything()
      );
    });
  });

  describe('/run_ai_task handler', () => {
    it('returns error when no prompt provided', async () => {
      const { handleRunAiTask } = await import('../../src/bot/handlers/commands/runAiTask');
      const ctx = createMockContext({ match: '' });
      await handleRunAiTask(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('Usage'),
        expect.anything()
      );
    });

    it('queues job when prompt provided', async () => {
      (prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'ai-job-id-abcdef12',
        actionType: 'run_ai_task',
        status: 'queued',
        attempts: 0,
        maxAttempts: 3,
        createdAt: new Date(),
        triggeredBy: '123456789',
      });

      const { handleRunAiTask } = await import('../../src/bot/handlers/commands/runAiTask');
      const ctx = createMockContext({ match: 'summarize my logs' });
      await handleRunAiTask(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining('queued'),
        expect.anything()
      );
    });
  });
});
