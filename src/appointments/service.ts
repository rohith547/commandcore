import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { notificationSender } from '../notifications/sender';

const log = createLogger('appointments');

export interface AppointmentRecord {
  id: string;
  title: string;
  contactName: string | null;
  dueDate: Date | null;
  done: boolean;
  nagCount: number;
  lastNagAt: Date | null;
  userId: string;
  createdAt: Date;
}

export async function addAppointment(title: string, userId: string, options: { contactName?: string; dueDate?: Date } = {}): Promise<AppointmentRecord> {
  return prisma.appointment.create({
    data: {
      title,
      userId,
      contactName: options.contactName ?? null,
      dueDate: options.dueDate ?? null,
    },
  }) as Promise<AppointmentRecord>;
}

export async function listAppointments(userId: string): Promise<AppointmentRecord[]> {
  return prisma.appointment.findMany({
    where: { userId, done: false },
    orderBy: { createdAt: 'asc' },
  }) as Promise<AppointmentRecord[]>;
}

export async function completeAppointment(idPrefix: string, userId: string): Promise<AppointmentRecord | null> {
  const appt = await prisma.appointment.findFirst({
    where: { userId, done: false, id: { startsWith: idPrefix } },
  });
  if (!appt) return null;
  return prisma.appointment.update({
    where: { id: appt.id },
    data: { done: true },
  }) as Promise<AppointmentRecord>;
}

export async function deleteAppointment(idPrefix: string, userId: string): Promise<boolean> {
  const appt = await prisma.appointment.findFirst({
    where: { userId, id: { startsWith: idPrefix } },
  });
  if (!appt) return false;
  await prisma.appointment.delete({ where: { id: appt.id } });
  return true;
}

export async function nagPendingAppointments(): Promise<void> {
  const pending = await prisma.appointment.findMany({ where: { done: false } });
  if (pending.length === 0) return;

  const now = new Date();
  const nagLines = [`⏰ <b>Pending Appointments (${pending.length})</b>\nDon't put these off!\n`];

  for (const appt of pending as AppointmentRecord[]) {
    const days = Math.floor((now.getTime() - appt.createdAt.getTime()) / 86400000);
    const dueStr = appt.dueDate ? `  due ${appt.dueDate.toLocaleDateString()}` : '';
    const age = days > 0 ? `  <i>(${days}d pending)</i>` : '';
    nagLines.push(`• <code>${appt.id.slice(0, 6)}</code> ${appt.title}${dueStr}${age}`);

    await prisma.appointment.update({
      where: { id: appt.id },
      data: { nagCount: { increment: 1 }, lastNagAt: now },
    });
  }

  nagLines.push('\n<i>/doneapp &lt;id&gt; to mark complete</i>');
  await notificationSender.broadcast(nagLines.join('\n'), { parse_mode: 'HTML' });
  log.info({ count: pending.length }, 'Sent appointment nag');
}

let nagTimeout: ReturnType<typeof setTimeout> | null = null;

function scheduleNextNag(): void {
  const now = new Date();
  const next9am = new Date(now);
  next9am.setHours(9, 0, 0, 0);
  if (next9am <= now) next9am.setDate(next9am.getDate() + 1);
  const msUntil = next9am.getTime() - now.getTime();
  nagTimeout = setTimeout(() => {
    void nagPendingAppointments();
    scheduleNextNag();
  }, msUntil);
  log.info({ nextNagAt: next9am.toISOString() }, 'Appointment nag scheduled');
}

export function startAppointmentNagger(): void {
  scheduleNextNag();
}

export function stopAppointmentNagger(): void {
  if (nagTimeout) { clearTimeout(nagTimeout); nagTimeout = null; }
}
