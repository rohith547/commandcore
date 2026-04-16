import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import { actionRegistry } from '../registry';
import { createLogger } from '../../logger';

const execAsync = promisify(exec);
const log = createLogger('action:deploy-code');

const paramsSchema = z.object({
  repoPath: z.string().min(1, 'repoPath is required'),
  branch: z.string().default('main'),
  buildCmd: z.string().default('npm run build'),
  restartService: z.string().optional(),
});

actionRegistry.register({
  name: 'deploy_code',
  description: 'Pull latest code, install deps, build, and optionally restart a service',
  paramsSchema,
  maxAttempts: 1,
  handler: async (input) => {
    const { repoPath, branch, buildCmd, restartService } = input.params as z.infer<typeof paramsSchema>;
    log.info({ repoPath, branch }, 'Starting deploy');

    const steps: string[] = [];

    const run = async (label: string, cmd: string): Promise<string> => {
      try {
        const { stdout, stderr } = await execAsync(cmd, { cwd: repoPath, timeout: 120_000 });
        const out = (stdout + stderr).trim().slice(0, 300);
        steps.push(`✅ ${label}`);
        log.info({ label, out }, 'Deploy step done');
        return out;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        steps.push(`❌ ${label}: ${msg.slice(0, 100)}`);
        throw new Error(`Deploy step "${label}" failed: ${msg.slice(0, 200)}`);
      }
    };

    try {
      await run('git fetch', `git fetch origin ${branch}`);
      await run('git pull', `git pull origin ${branch}`);
      await run('npm install', 'npm ci --prefer-offline');
      await run('build', buildCmd);

      if (restartService) {
        await run('restart', `pm2 restart ${restartService} --no-daemon`);
      }

      return {
        success: true,
        message: steps.join('\n'),
        summary: `🚀 Deployed ${branch} in ${repoPath}`,
      };
    } catch (err) {
      return {
        success: false,
        message: steps.join('\n'),
        summary: `❌ Deploy failed at: ${steps.at(-1)}`,
      };
    }
  },
});
