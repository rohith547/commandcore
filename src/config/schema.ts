import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

const commaSeparatedNumbers = z
  .string()
  .min(1, 'At least one Telegram user ID is required')
  .transform((val) => {
    const ids = val.split(',').map((s) => s.trim()).filter(Boolean);
    return ids.map((id) => {
      const num = Number(id);
      if (isNaN(num)) throw new Error(`Invalid Telegram user ID: ${id}`);
      return num;
    });
  });

export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z
    .string()
    .default('3000')
    .transform((v) => parseInt(v, 10)),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  TELEGRAM_ALLOWED_USER_IDS: commaSeparatedNumbers,
  DATABASE_URL: z.string().default('file:./data/commandcore.db'),
  REDIS_URL: z.string().optional(),
  API_SECRET_KEY: z.string().optional(),
  AI_PROVIDER: z.enum(['mock', 'openai', 'anthropic', 'ollama']).default('mock'),
  AI_API_KEY: z.string().optional(),
  OLLAMA_BASE_URL: z.string().optional(),
  OLLAMA_MODEL: z.string().optional(),
  APP_VERSION: z.string().default('1.0.0'),
  WEBHOOK_DOMAIN: z.string().url().optional(),
  WEBHOOK_SECRET: z.string().optional(),
});

export type AppConfig = z.infer<typeof configSchema>;

export function loadConfig(): AppConfig {
  // Load .env file based on environment
  const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
  dotenv.config({ path: path.resolve(process.cwd(), envFile) });

  const result = configSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  - ${e.path.join('.')}: ${e.message}`)
      .join('\n');
    throw new Error(`Invalid configuration:\n${errors}`);
  }

  return result.data;
}
