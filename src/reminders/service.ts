import { prisma } from '../db/client';
import { notificationSender } from '../notifications/sender';
import { getAllowlistService } from '../auth/allowlist';
import { createLogger } from '../logger';
import { parseDateTime } from '../utils/dateParser';

const log = createLogger('reminders');

export interface ReminderRecord {
  id: string;
  message: string;
  fireAt: Date;
  fired: boolean;
  createdBy: string;
  createdAt: Date;
}

/**
 * Parse human-friendly time strings:
 * "30m", "2h", "1h30m", "9am", "5pm", "tomorrow 3pm", "in 45 minutes"
 */
export function parseReminderTime(input: string): Date | null {
  const now = new Date();
  const lower = input.trim().toLowerCase();

  // Relative: 30m, 2h, 1h30m, 45s
  const relative = lower.match(/^(?:in\s+)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (relative && (relative[1] || relative[2] || relative[3])) {
    const h = parseInt(relative[1] ?? '0', 10);
    const m = parseInt(relative[2] ?? '0', 10);
    const s = parseInt(relative[3] ?? '0', 10);
    const ms = (h * 3600 + m * 60 + s) * 1000;
    if (ms <= 0) return null;
    return new Date(now.getTime() + ms);
  }

  // Time today or tomorrow: "9am", "5:30pm", "17:00"
  const timeMatch = lower.match(/^(?:(tomorrow)\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (timeMatch) {
    let [, tomorrow, hourStr, minStr, ampm] = timeMatch;
    let hour = parseInt(hourStr, 10);
    const min = parseInt(minStr ?? '0', 10);
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    const target = new Date(now);
    if (tomorrow) target.setDate(target.getDate() + 1);
    target.setHours(hour, min, 0, 0);
    // If time already passed today, schedule for tomorrow
    if (!tomorrow && target <= now) target.setDate(target.getDate() + 1);
    return target;
  }

  // Fallback: try chrono-node for richer date parsing ("friday at 3pm", "next monday", etc.)
  const chronoParsed = parseDateTime(lower);
  if (chronoParsed && chronoParsed > now) {
    return chronoParsed;
  }

  return null;
}

export async function createReminder(message: string, fireAt: Date, createdBy: string): Promise<ReminderRecord> {
  return prisma.reminder.create({ data: { message, fireAt, createdBy } }) as Promise<ReminderRecord>;
}

export async function listReminders(createdBy: string): Promise<ReminderRecord[]> {
  return prisma.reminder.findMany({
    where: { createdBy, fired: false },
    orderBy: { fireAt: 'asc' },
  }) as Promise<ReminderRecord[]>;
}

export async function deleteReminder(id: string): Promise<boolean> {
  const existing = await prisma.reminder.findUnique({ where: { id } });
  if (!existing) return false;
  await prisma.reminder.delete({ where: { id } });
  return true;
}

export async function fireReadyReminders(): Promise<void> {
  const now = new Date();
  const due = await prisma.reminder.findMany({
    where: { fired: false, fireAt: { lte: now } },
  });

  for (const reminder of due) {
    try {
      await prisma.reminder.update({ where: { id: reminder.id }, data: { fired: true } });

      const ids = getAllowlistService().getAllowedIds();
      for (const id of ids) {
        await notificationSender.sendToUser(
          String(id),
          `⏰ <b>Reminder</b>\n${reminder.message}`,
        );
      }
      log.info({ reminderId: reminder.id }, 'Reminder fired');
    } catch (err) {
      log.error({ err, reminderId: reminder.id }, 'Failed to fire reminder');
    }
  }
}

let _timer: ReturnType<typeof setInterval> | null = null;

export function startReminderRunner(intervalMs = 30_000): void {
  log.info('Reminder runner started');
  _timer = setInterval(() => { void fireReadyReminders(); }, intervalMs);
}

export function stopReminderRunner(): void {
  if (_timer) { clearInterval(_timer); _timer = null; }
}
