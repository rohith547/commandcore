import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { type AlertRecord, type CreateAlertInput } from './types';
import { evaluateRules } from '../alertRules/service';

const log = createLogger('alert-service');

class AlertService {
  async create(input: CreateAlertInput): Promise<AlertRecord> {
    // Deduplication: if same dedupKey exists within last 5 minutes, increment count
    if (input.dedupKey) {
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
      const existing = await prisma.alert.findFirst({
        where: { dedupKey: input.dedupKey, createdAt: { gte: fiveMinAgo } },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        const updated = await prisma.alert.update({
          where: { id: existing.id },
          data: { dedupCount: { increment: 1 }, message: input.message },
        });
        log.info({ alertId: existing.id, dedupCount: updated.dedupCount }, 'Alert deduplicated');
        return updated as AlertRecord;
      }
    }

    const alert = await prisma.alert.create({
      data: {
        severity: input.severity,
        title: input.title,
        message: input.message,
        source: input.source,
        jobId: input.jobId,
        dedupKey: input.dedupKey,
      },
    });
    log.info({ alertId: alert.id, severity: alert.severity, title: alert.title }, 'Alert created');

    // Fire-and-forget rule evaluation (non-blocking, non-fatal)
    evaluateRules({ severity: alert.severity, source: alert.source, title: alert.title }).catch(
      (err) => log.error({ err }, 'Alert rule evaluation failed'),
    );

    return alert as AlertRecord;
  }

  async getUnread(): Promise<AlertRecord[]> {
    return prisma.alert.findMany({
      where: { isRead: false },
      orderBy: { createdAt: 'desc' },
    }) as Promise<AlertRecord[]>;
  }

  async markRead(id: string): Promise<void> {
    await prisma.alert.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllRead(): Promise<void> {
    await prisma.alert.updateMany({
      where: { isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    log.info('All alerts marked as read');
  }

  async list(limit = 20): Promise<AlertRecord[]> {
    return prisma.alert.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    }) as Promise<AlertRecord[]>;
  }
}

export const alertService = new AlertService();
