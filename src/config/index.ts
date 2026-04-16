import { loadConfig, type AppConfig } from './schema';

let _config: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!_config) {
    _config = loadConfig();
  }
  return _config;
}

// Allow resetting config (useful in tests)
export function resetConfig(): void {
  _config = null;
}

export function isTesting(): boolean {
  return getConfig().NODE_ENV === 'test';
}

export const config = new Proxy({} as AppConfig, {
  get(_target, prop: string) {
    return getConfig()[prop as keyof AppConfig];
  },
});

export type { AppConfig };
