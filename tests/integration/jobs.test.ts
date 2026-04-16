import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '../../src/db/client';
import { jobService } from '../../src/jobs/service';

const mockJob = {
  id: 'job-uuid-1234',
  actionType: 'run_health_check',
  status: 'queued',
  input: null,
  output: null,
  errorMessage: null,
  errorStack: null,
  attempts: 0,
  maxAttempts: 3,
  createdAt: new Date(),
  startedAt: null,
  completedAt: null,
  durationMs: null,
  triggeredBy: '123456789',
  correlationId: 'corr-id-1',
};

describe('JobService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createJob creates a DB record', async () => {
    (prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue(mockJob);

    const job = await jobService.createJob({
      actionType: 'run_health_check',
      triggeredBy: '123456789',
    });

    expect(prisma.job.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actionType: 'run_health_check',
          status: 'queued',
          triggeredBy: '123456789',
        }),
      })
    );
    expect(job.id).toBe('job-uuid-1234');
  });

  it('getJob retrieves a job by ID', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockJob);

    const job = await jobService.getJob('job-uuid-1234');
    expect(job).not.toBeNull();
    expect(job!.id).toBe('job-uuid-1234');
  });

  it('getJob returns null when not found', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const job = await jobService.getJob('nonexistent');
    expect(job).toBeNull();
  });

  it('listJobs returns array of jobs', async () => {
    (prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockJob]);

    const jobs = await jobService.listJobs({ limit: 10 });
    expect(jobs).toHaveLength(1);
    expect(jobs[0].actionType).toBe('run_health_check');
  });

  it('listJobs filters by status', async () => {
    (prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    await jobService.listJobs({ status: 'failed' });
    expect(prisma.job.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'failed' },
      })
    );
  });

  it('cancelJob returns false when job not found', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const result = await jobService.cancelJob('nonexistent');
    expect(result).toBe(false);
  });

  it('cancelJob returns false for already-completed job', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...mockJob, status: 'success',
    });
    const result = await jobService.cancelJob('job-uuid-1234');
    expect(result).toBe(false);
  });

  it('cancelJob updates status to cancelled', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...mockJob, status: 'queued',
    });
    (prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({ ...mockJob, status: 'cancelled' });

    const result = await jobService.cancelJob('job-uuid-1234');
    expect(result).toBe(true);
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'cancelled' }),
      })
    );
  });

  it('markRunning updates job status', async () => {
    (prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({});
    await jobService.markRunning('job-uuid-1234');
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'running' }),
      })
    );
  });

  it('markSuccess sets output and completion time', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ ...mockJob, startedAt: new Date() });
    (prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({});

    await jobService.markSuccess('job-uuid-1234', { result: 'ok' });
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'success' }),
      })
    );
  });

  it('markFailed captures error message', async () => {
    (prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ ...mockJob, startedAt: new Date() });
    (prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({});

    await jobService.markFailed('job-uuid-1234', new Error('Something went wrong'));
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'failed',
          errorMessage: 'Something went wrong',
        }),
      })
    );
  });

  it('addJobLog creates a log entry', async () => {
    (prisma.jobLog.create as ReturnType<typeof vi.fn>).mockResolvedValue({});
    await jobService.addJobLog('job-uuid-1234', 'info', 'Job started', { key: 'value' });
    expect(prisma.jobLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: 'job-uuid-1234',
          level: 'info',
          message: 'Job started',
        }),
      })
    );
  });
});
