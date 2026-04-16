import { type AppConfig } from '../config/schema';
import { createLogger } from '../logger';

const log = createLogger('auth');

export class AllowlistService {
  private readonly allowedIds: Set<number>;

  constructor(config: AppConfig) {
    this.allowedIds = new Set(config.TELEGRAM_ALLOWED_USER_IDS);
    log.info({ count: this.allowedIds.size }, 'Allowlist initialized');
  }

  isAllowed(telegramId: string | number): boolean {
    const id = typeof telegramId === 'string' ? parseInt(telegramId, 10) : telegramId;
    if (isNaN(id)) return false;
    return this.allowedIds.has(id);
  }

  getAllowedIds(): number[] {
    return Array.from(this.allowedIds);
  }

  logUnauthorizedAttempt(telegramId: string | number, username?: string): void {
    log.warn(
      { telegramId: String(telegramId), username: username ?? 'unknown' },
      'Unauthorized access attempt'
    );
  }
}

let _instance: AllowlistService | null = null;

export function getAllowlistService(config?: AppConfig): AllowlistService {
  if (!_instance) {
    if (!config) throw new Error('AllowlistService not initialized');
    _instance = new AllowlistService(config);
  }
  return _instance;
}

export function resetAllowlistService(): void {
  _instance = null;
}
