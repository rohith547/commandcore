import { google } from 'googleapis';
import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { getAuthenticatedClient } from '../email/auth';
import { parseDateTime } from '../utils/dateParser';

const log = createLogger('calendar');

export interface CalendarEventRecord {
  id: string;
  gcalId: string | null;
  title: string;
  description: string | null;
  startTime: Date;
  endTime: Date | null;
  location: string | null;
  userId: string;
  synced: boolean;
  createdAt: Date;
}

export async function createEvent(
  title: string,
  startTime: Date,
  userId: string,
  options: { endTime?: Date; description?: string; location?: string } = {},
): Promise<CalendarEventRecord> {
  let gcalId: string | null = null;

  try {
    const auth = await getAuthenticatedClient();
    if (auth) {
      const calendar = google.calendar({ version: 'v3', auth });
      const event = await calendar.events.insert({
        calendarId: 'primary',
        requestBody: {
          summary: title,
          description: options.description,
          location: options.location,
          start: { dateTime: startTime.toISOString() },
          end: {
            dateTime: (options.endTime ?? new Date(startTime.getTime() + 3600000)).toISOString(),
          },
        },
      });
      gcalId = event.data.id ?? null;
      log.info({ gcalId, title }, 'Calendar event created in Google Calendar');
    }
  } catch (err) {
    log.warn({ err }, 'Google Calendar API unavailable — saving locally only');
  }

  return prisma.calendarEvent.create({
    data: {
      title,
      startTime,
      endTime: options.endTime ?? null,
      description: options.description ?? null,
      location: options.location ?? null,
      userId,
      gcalId,
      synced: gcalId !== null,
    },
  }) as Promise<CalendarEventRecord>;
}

export async function listEvents(userId: string, days = 7): Promise<CalendarEventRecord[]> {
  const auth = await getAuthenticatedClient();

  if (auth) {
    try {
      const calendar = google.calendar({ version: 'v3', auth });
      const now = new Date();
      const future = new Date(now.getTime() + days * 86400000);
      const resp = await calendar.events.list({
        calendarId: 'primary',
        timeMin: now.toISOString(),
        timeMax: future.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 50,
      });

      const items = resp.data.items ?? [];
      const events: CalendarEventRecord[] = items.map((e) => ({
        id: e.id ?? '',
        gcalId: e.id ?? null,
        title: e.summary ?? '(no title)',
        description: e.description ?? null,
        startTime: new Date(e.start?.dateTime ?? e.start?.date ?? Date.now()),
        endTime: e.end?.dateTime ? new Date(e.end.dateTime) : null,
        location: e.location ?? null,
        userId,
        synced: true,
        createdAt: new Date(),
      }));
      return events;
    } catch (err) {
      log.warn({ err }, 'Failed to list from Google Calendar — falling back to local DB');
    }
  }

  const now = new Date();
  const future = new Date(now.getTime() + days * 86400000);
  return prisma.calendarEvent.findMany({
    where: { userId, startTime: { gte: now, lte: future } },
    orderBy: { startTime: 'asc' },
  }) as Promise<CalendarEventRecord[]>;
}

export async function deleteEvent(gcalId: string, userId: string): Promise<boolean> {
  const auth = await getAuthenticatedClient();

  if (auth) {
    try {
      const calendar = google.calendar({ version: 'v3', auth });
      await calendar.events.delete({ calendarId: 'primary', eventId: gcalId });
      log.info({ gcalId }, 'Deleted from Google Calendar');
    } catch (err) {
      log.warn({ err }, 'Failed to delete from Google Calendar');
    }
  }

  const local = await prisma.calendarEvent.findFirst({
    where: { userId, OR: [{ gcalId }, { id: { startsWith: gcalId } }] },
  });
  if (local) {
    await prisma.calendarEvent.delete({ where: { id: local.id } });
    return true;
  }
  return false;
}

// Parse a human-friendly event string like '"dentist friday 3pm"'
export function parseEventText(text: string): { title: string; startTime: Date } | null {
  const clean = text.replace(/^["']|["']$/g, '').trim();
  if (!clean) return null;

  // Try chrono-node first
  const parsed = parseDateTime(clean);
  if (parsed) {
    const titleOnly = clean
      .replace(
        /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+\w+|\d{1,2}(am|pm|:\d{2}))\b/gi,
        '',
      )
      .trim()
      .replace(/\s{2,}/g, ' ');
    return { title: titleOnly || clean, startTime: parsed };
  }

  // Simple fallback: day-of-week + time
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const now = new Date();
  let startTime: Date | null = null;

  const dayMatch = clean.match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  const timeMatch = clean.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);

  if (dayMatch) {
    const dayStr = dayMatch[1].toLowerCase();
    const target = new Date(now);
    if (dayStr === 'today') {
      // keep today's date
    } else if (dayStr === 'tomorrow') {
      target.setDate(target.getDate() + 1);
    } else {
      const targetDay = days.indexOf(dayStr);
      const currentDay = now.getDay();
      let diff = targetDay - currentDay;
      if (diff <= 0) diff += 7;
      target.setDate(target.getDate() + diff);
    }

    if (timeMatch) {
      let hour = parseInt(timeMatch[1], 10);
      const min = parseInt(timeMatch[2] ?? '0', 10);
      const ampm = timeMatch[3].toLowerCase();
      if (ampm === 'pm' && hour < 12) hour += 12;
      if (ampm === 'am' && hour === 12) hour = 0;
      target.setHours(hour, min, 0, 0);
    } else {
      target.setHours(9, 0, 0, 0);
    }
    startTime = target;
  } else if (timeMatch) {
    const target = new Date(now);
    let hour = parseInt(timeMatch[1], 10);
    const min = parseInt(timeMatch[2] ?? '0', 10);
    const ampm = timeMatch[3].toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    target.setHours(hour, min, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    startTime = target;
  }

  if (!startTime) return null;

  const title = clean
    .replace(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(am|pm)\b/gi, '')
    .trim()
    .replace(/\s{2,}/g, ' ');

  return { title: title || clean, startTime };
}

export function startCalendarSync(): void {
  // No-op stub — full sync not yet implemented
}

export function stopCalendarSync(): void {
  // No-op stub
}
