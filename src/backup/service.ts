import fs from 'fs';
import path from 'path';
import { createLogger } from '../logger';
import { notificationSender } from '../notifications/sender';

const log = createLogger('backup');

const DB_PATH = process.env.DATABASE_URL?.replace('file:', '') ?? './data/commandcore.db';
const BACKUP_DIR = path.resolve(process.cwd(), 'backups');
const MAX_BACKUPS = 7;

let _timer: NodeJS.Timeout | null = null;

export async function runBackup(): Promise<{ success: boolean; file?: string; error?: string }> {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const dbPath = path.resolve(process.cwd(), DB_PATH);
    if (!fs.existsSync(dbPath)) {
      return { success: false, error: `DB file not found: ${dbPath}` };
    }

    const ts = new Date().toISOString().replace(/:/g, '-').replace(/\.\d+Z$/, '');
    const filename = `commandcore-${ts}.db`;
    const dest = path.join(BACKUP_DIR, filename);

    fs.copyFileSync(dbPath, dest);
    log.info({ dest }, 'Database backup created');

    // Prune old backups — keep only the MAX_BACKUPS newest
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.db'))
      .map((f) => ({ file: f, mtime: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime() }))
      .sort((a, b) => b.mtime - a.mtime);

    for (const old of files.slice(MAX_BACKUPS)) {
      fs.unlinkSync(path.join(BACKUP_DIR, old.file));
      log.info({ file: old.file }, 'Pruned old backup');
    }

    return { success: true, file: filename };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    log.error({ err }, 'Backup failed');
    return { success: false, error };
  }
}

export function listBackups(): Array<{ file: string; size: string; date: string }> {
  if (!fs.existsSync(BACKUP_DIR)) return [];

  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db'))
    .map((f) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      return { file: f, mtime: stat.mtime, size: stat.size };
    })
    .sort((a, b) => b.mtime.getTime() - a.mtime.getTime())
    .map(({ file, mtime, size }) => ({
      file,
      size: formatBytes(size),
      date: mtime.toLocaleString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true,
      }),
    }));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function scheduleNextBackup(): void {
  const now = new Date();
  const next2am = new Date(now);
  next2am.setHours(2, 0, 0, 0);
  if (next2am <= now) next2am.setDate(next2am.getDate() + 1);
  const msUntil = next2am.getTime() - now.getTime();

  _timer = setTimeout(() => {
    void runBackup().then(async (result) => {
      if (result.success && result.file) {
        const backups = listBackups();
        const backup = backups.find((b) => b.file === result.file);
        const size = backup?.size ?? '';
        await notificationSender.broadcast(
          `🗄️ <b>Daily backup complete</b>\n<code>${result.file}</code>${size ? `  (${size})` : ''}`,
          { parse_mode: 'HTML' },
        );
      } else {
        await notificationSender.broadcast(
          `⚠️ <b>Backup failed</b>\n${result.error ?? 'Unknown error'}`,
          { parse_mode: 'HTML' },
        );
      }
    });
    scheduleNextBackup();
  }, msUntil);

  log.info({ nextBackupAt: next2am.toISOString() }, 'Backup scheduled');
}

export function startBackupRunner(): void {
  scheduleNextBackup();
}

export function stopBackupRunner(): void {
  if (_timer) {
    clearTimeout(_timer);
    _timer = null;
  }
}
