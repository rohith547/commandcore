import * as chrono from 'chrono-node';

export function parseDateTime(text: string): Date | null {
  const results = chrono.parse(text);
  if (results.length === 0) return null;
  return results[0].date();
}

export function formatDateTime(date: Date): string {
  return date.toLocaleString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}
