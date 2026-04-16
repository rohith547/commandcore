/**
 * Truncate a string to max characters, appending ellipsis if needed.
 */
export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + '...';
}

/**
 * Format milliseconds as human-readable duration.
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (remainingSeconds === 0) return `${minutes}m`;
  return `${minutes}m ${remainingSeconds}s`;
}

/**
 * Map job status to an emoji + label.
 */
export function formatJobStatus(status: string): string {
  const map: Record<string, string> = {
    queued: '⏳ queued',
    running: '🔄 running',
    success: '✅ success',
    failed: '❌ failed',
    cancelled: '🚫 cancelled',
  };
  return map[status] ?? `❓ ${status}`;
}

/**
 * Format a Date or ISO string for Telegram display.
 */
export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return 'N/A';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/**
 * Format time elapsed since a date.
 */
export function timeAgo(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const ms = Date.now() - d.getTime();
  if (ms < 60_000) return 'just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
  return `${Math.floor(ms / 86_400_000)}d ago`;
}

/**
 * Format multiple sections into a Telegram HTML message.
 */
export function formatTelegramMessage(
  sections: { title: string; body: string }[]
): string {
  return sections
    .map(({ title, body }) => `<b>${escapeHtml(title)}</b>\n${body}`)
    .join('\n\n');
}

/**
 * Escape HTML special chars for Telegram HTML parse mode.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Format a job record for Telegram display.
 */
export function formatJobSummary(job: {
  id: string;
  actionType: string;
  status: string;
  createdAt: Date | string;
  startedAt?: Date | string | null;
  completedAt?: Date | string | null;
  durationMs?: number | null;
  output?: string | null;
  errorMessage?: string | null;
  attempts: number;
}): string {
  const shortId = job.id.slice(0, 8);
  const lines: string[] = [
    `<b>Job</b> <code>${shortId}</code>`,
    `<b>Action:</b> ${escapeHtml(job.actionType)}`,
    `<b>Status:</b> ${formatJobStatus(job.status)}`,
    `<b>Created:</b> ${formatDate(job.createdAt)}`,
  ];

  if (job.startedAt) {
    lines.push(`<b>Started:</b> ${formatDate(job.startedAt)}`);
  }
  if (job.completedAt) {
    lines.push(`<b>Completed:</b> ${formatDate(job.completedAt)}`);
  }
  if (job.durationMs != null) {
    lines.push(`<b>Duration:</b> ${formatDuration(job.durationMs)}`);
  }
  if (job.attempts > 0) {
    lines.push(`<b>Attempts:</b> ${job.attempts}`);
  }
  if (job.output) {
    lines.push(`<b>Output:</b>\n<pre>${escapeHtml(truncate(job.output, 300))}</pre>`);
  }
  if (job.errorMessage) {
    lines.push(`<b>Error:</b>\n<code>${escapeHtml(truncate(job.errorMessage, 200))}</code>`);
  }

  return lines.join('\n');
}

/**
 * Short one-line job summary for lists.
 */
export function formatJobLine(job: {
  id: string;
  actionType: string;
  status: string;
  createdAt: Date | string;
}): string {
  const shortId = job.id.slice(0, 8);
  return `<code>${shortId}</code> ${formatJobStatus(job.status)} — ${escapeHtml(job.actionType)} — ${timeAgo(job.createdAt)}`;
}

/**
 * Severity emoji for alerts.
 */
export function formatAlertSeverity(severity: string): string {
  const map: Record<string, string> = {
    info: 'ℹ️',
    warning: '⚠️',
    error: '🔴',
    critical: '🚨',
  };
  return map[severity] ?? '📢';
}
