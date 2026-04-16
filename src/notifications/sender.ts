import { type Bot, type Context } from 'grammy';
import { createLogger } from '../logger';
import { type JobRecord } from '../jobs/types';
import { type AlertRecord } from '../alerts/types';
import { formatJobSummary, formatAlertSeverity, escapeHtml, truncate } from '../utils/format';

const log = createLogger('notifications');

// Simple per-user cooldown: prevent sending more than 1 msg/sec per user
const cooldowns = new Map<string, number>();
const COOLDOWN_MS = 1000;

class NotificationSender {
  private bot: Bot<Context> | null = null;

  setBot(bot: Bot<Context>): void {
    this.bot = bot;
  }

  private canSend(telegramId: string): boolean {
    const last = cooldowns.get(telegramId);
    if (!last || Date.now() - last > COOLDOWN_MS) {
      cooldowns.set(telegramId, Date.now());
      return true;
    }
    return false;
  }

  async sendToUser(telegramId: string, message: string): Promise<void> {
    if (!this.bot) {
      log.warn('NotificationSender: bot not initialized');
      return;
    }
    if (!this.canSend(telegramId)) {
      await new Promise((r) => setTimeout(r, COOLDOWN_MS));
    }
    try {
      await this.bot.api.sendMessage(telegramId, message, { parse_mode: 'HTML' });
    } catch (err) {
      log.error({ err, telegramId }, 'Failed to send Telegram notification');
    }
  }

  async sendJobUpdate(telegramId: string, job: JobRecord): Promise<void> {
    const msg = formatJobSummary(job);
    await this.sendToUser(telegramId, msg);
  }

  async broadcastJobResult(job: JobRecord): Promise<void> {
    if (!this.bot) return;
    const { getAllowlistService } = await import('../auth/allowlist');
    const allowlist = getAllowlistService();
    const ids = allowlist.getAllowedIds();
    // Only notify for jobs that were triggered by a user (not internal/cron triggers)
    const isSystemTrigger = ['cron', 'rule', 'github-push', 'api', 'system', 'ping-check'].includes(job.triggeredBy);
    const isDead = job.status === 'dead';
    // Always notify dead jobs; for others notify if user-triggered or it's a failure
    if (!isDead && isSystemTrigger && job.status === 'success') return;

    for (const id of ids) {
      await this.sendJobUpdate(String(id), job);
    }
  }

  async broadcast(text: string, options?: { parse_mode?: 'HTML' | 'MarkdownV2' | 'Markdown' }): Promise<void> {
    if (!this.bot) return;
    const { getAllowlistService } = await import('../auth/allowlist');
    const allowlist = getAllowlistService();
    const ids = allowlist.getAllowedIds();
    for (const id of ids) {
      try {
        await this.bot.api.sendMessage(String(id), text, options as Parameters<typeof this.bot.api.sendMessage>[2]);
      } catch (err) {
        log.error({ err, telegramId: String(id) }, 'Failed to broadcast message');
      }
    }
  }

  async sendAlert(telegramId: string, alert: AlertRecord): Promise<void> {
    const icon = formatAlertSeverity(alert.severity);
    const msg = [
      `${icon} <b>${escapeHtml(alert.title)}</b>`,
      escapeHtml(truncate(alert.message, 400)),
      alert.source ? `<i>Source: ${escapeHtml(alert.source)}</i>` : '',
    ]
      .filter(Boolean)
      .join('\n');
    await this.sendToUser(telegramId, msg);
  }

  async sendError(telegramId: string, error: string): Promise<void> {
    const msg = `❌ <b>Error</b>\n<code>${escapeHtml(truncate(error, 300))}</code>`;
    await this.sendToUser(telegramId, msg);
  }
}

export const notificationSender = new NotificationSender();
