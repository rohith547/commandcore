import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '../../src/db/client';

describe('Cron service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listCronJobs returns all cron jobs', async () => {
    (prisma.cronJob.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: '1', name: 'health-check', schedule: '*/5 * * * *', actionType: 'run_health_check', params: null, enabled: true, lastRunAt: null, nextRunAt: null, createdBy: '123', createdAt: new Date() },
    ]);
    const { listCronJobs } = await import('../../src/cron/service');
    const jobs = await listCronJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].name).toBe('health-check');
  });

  it('deleteCronJob returns null if not found', async () => {
    (prisma.cronJob.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const { deleteCronJob } = await import('../../src/cron/service');
    const result = await deleteCronJob('nonexistent');
    expect(result).toBeNull();
  });

  it('toggleCronJob flips enabled flag', async () => {
    const existing = { id: '1', name: 'test', schedule: '* * * * *', actionType: 'run_health_check', params: null, enabled: true, lastRunAt: null, nextRunAt: null, createdBy: '123', createdAt: new Date() };
    (prisma.cronJob.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(existing);
    (prisma.cronJob.update as ReturnType<typeof vi.fn>).mockResolvedValue({ ...existing, enabled: false });
    const { toggleCronJob } = await import('../../src/cron/service');
    const result = await toggleCronJob('test');
    expect(result?.enabled).toBe(false);
  });
});

describe('Alert rules service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listAlertRules returns all rules', async () => {
    (prisma.alertRule.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: '1', name: 'restart-on-crash', conditionJson: '{"severity":"critical"}', actionType: 'run_health_check', actionParams: null, enabled: true, triggeredCount: 0, createdBy: '123', createdAt: new Date() },
    ]);
    const { listAlertRules } = await import('../../src/alertRules/service');
    const rules = await listAlertRules();
    expect(rules).toHaveLength(1);
    expect(rules[0].name).toBe('restart-on-crash');
  });

  it('evaluateRules triggers matching rules', async () => {
    (prisma.alertRule.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: '1', name: 'test-rule', conditionJson: '{"severity":"critical"}', actionType: 'run_health_check', actionParams: null, enabled: true, triggeredCount: 0, createdBy: '123', createdAt: new Date() },
    ]);
    (prisma.alertRule.update as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'job-1', status: 'queued', actionType: 'run_health_check', attempts: 0, maxAttempts: 3, createdAt: new Date(), triggeredBy: 'alert-rule:test-rule' });

    const { evaluateRules } = await import('../../src/alertRules/service');
    await evaluateRules({ severity: 'critical', source: 'monitor', title: 'App Down' });

    expect(prisma.job.create).toHaveBeenCalled();
    expect(prisma.alertRule.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { triggeredCount: { increment: 1 } } }),
    );
  });

  it('evaluateRules skips non-matching rules', async () => {
    (prisma.alertRule.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: '1', name: 'test-rule', conditionJson: '{"severity":"critical"}', actionType: 'run_health_check', actionParams: null, enabled: true, triggeredCount: 0, createdBy: '123', createdAt: new Date() },
    ]);

    const { evaluateRules } = await import('../../src/alertRules/service');
    await evaluateRules({ severity: 'info', source: null, title: 'Normal Event' });

    expect(prisma.job.create).not.toHaveBeenCalled();
  });
});
