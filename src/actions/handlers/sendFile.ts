import { z } from 'zod';
import { readFile, stat } from 'fs/promises';
import { basename } from 'path';
import { actionRegistry } from '../registry';
import { createLogger } from '../../logger';

const log = createLogger('action:send-file');

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB (Telegram limit)

const paramsSchema = z.object({
  filePath: z.string().min(1, 'filePath is required'),
  caption: z.string().max(1024).optional(),
  // telegramChatId is resolved at notification layer; we return the file content in data
});

actionRegistry.register({
  name: 'send_file',
  description: 'Read a file from disk and send it via Telegram',
  paramsSchema,
  maxAttempts: 2,
  handler: async (input) => {
    const { filePath, caption } = input.params as z.infer<typeof paramsSchema>;
    log.info({ filePath }, 'Reading file for send');

    try {
      const stats = await stat(filePath);
      if (stats.size > MAX_FILE_SIZE) {
        return {
          success: false,
          message: `❌ File too large: ${(stats.size / 1024 / 1024).toFixed(1)} MB (max 20 MB)`,
          summary: '❌ File too large to send',
        };
      }

      const content = await readFile(filePath);
      const fileName = basename(filePath);

      // We encode as base64 in data so the notification layer can send it
      return {
        success: true,
        message: caption ?? `📎 ${fileName} (${(stats.size / 1024).toFixed(1)} KB)`,
        data: {
          fileName,
          fileSizeBytes: stats.size,
          fileBase64: content.toString('base64'),
          caption: caption ?? fileName,
        },
        summary: `📎 Sent ${fileName}`,
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      log.error({ filePath, err: error.message }, 'Failed to read file');
      return {
        success: false,
        message: `❌ Cannot read file "${filePath}": ${error.message}`,
        summary: '❌ File read failed',
      };
    }
  },
});
