import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import { actionRegistry } from '../registry';
import { createLogger } from '../../logger';

const execAsync = promisify(exec);
const log = createLogger('action:restart-service');

const paramsSchema = z.object({
  service: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/, 'service name must be alphanumeric'),
  method: z.enum(['pm2', 'systemd']).default('pm2'),
});

actionRegistry.register({
  name: 'restart_service',
  description: 'Restart a named PM2 or systemd service',
  paramsSchema,
  maxAttempts: 2,
  handler: async (input) => {
    const { service, method } = input.params as z.infer<typeof paramsSchema>;
    log.info({ service, method }, 'Restarting service');

    try {
      const cmd = method === 'pm2' ? `pm2 restart ${service} --no-daemon` : `sudo systemctl restart ${service}`;
      const { stdout, stderr } = await execAsync(cmd, { timeout: 15_000 });
      const output = (stdout + stderr).trim().slice(0, 500);

      log.info({ service, method }, 'Service restarted successfully');
      return {
        success: true,
        message: `✅ Service "${service}" restarted via ${method}`,
        data: { output },
        summary: `✅ Restarted ${service}`,
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      log.error({ service, err: error.message }, 'Failed to restart service');
      return {
        success: false,
        message: `❌ Failed to restart "${service}": ${error.message.slice(0, 300)}`,
        summary: `❌ Restart failed: ${service}`,
      };
    }
  },
});
