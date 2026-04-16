import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '../../src/db/client';
import { alertService } from '../../src/alerts/service';

const mockAlert = {
  id: 'alert-uuid-1234',
  severity: 'info',
  title: 'Test Alert',
  message: 'This is a test',
  source: 'test',
  jobId: null,
  isRead: false,
  createdAt: new Date(),
  readAt: null,
};

describe('AlertService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates an alert', async () => {
    (prisma.alert.create as ReturnType<typeof vi.fn>).mockResolvedValue(mockAlert);

    const alert = await alertService.create({
      severity: 'info',
      title: 'Test Alert',
      message: 'This is a test',
      source: 'test',
    });

    expect(prisma.alert.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          severity: 'info',
          title: 'Test Alert',
        }),
      })
    );
    expect(alert.id).toBe('alert-uuid-1234');
  });

  it('getUnread returns only unread alerts', async () => {
    (prisma.alert.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockAlert]);

    const alerts = await alertService.getUnread();
    expect(prisma.alert.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isRead: false } })
    );
    expect(alerts).toHaveLength(1);
  });

  it('markRead updates isRead and readAt', async () => {
    (prisma.alert.update as ReturnType<typeof vi.fn>).mockResolvedValue({});
    await alertService.markRead('alert-uuid-1234');
    expect(prisma.alert.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'alert-uuid-1234' },
        data: expect.objectContaining({ isRead: true }),
      })
    );
  });

  it('markAllRead updates all unread alerts', async () => {
    (prisma.alert.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 3 });
    await alertService.markAllRead();
    expect(prisma.alert.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isRead: false },
        data: expect.objectContaining({ isRead: true }),
      })
    );
  });

  it('list returns ordered alerts', async () => {
    (prisma.alert.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockAlert]);
    const alerts = await alertService.list(5);
    expect(prisma.alert.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5 })
    );
    expect(alerts).toHaveLength(1);
  });
});
