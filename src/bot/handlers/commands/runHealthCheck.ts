import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { getCallerInfo } from '../../middleware/auth';

export async function handleRunHealthCheck(ctx: Context): Promise<void> {
  const { telegramId } = getCallerInfo(ctx);
  const correlationId = (ctx as Context & { correlationId?: string }).correlationId;

  const job = await jobService.createJob({
    actionType: 'run_health_check',
    triggeredBy: telegramId,
    correlationId,
  });

  await ctx.reply(
    `✅ <b>Health check queued</b>\n\n` +
    `Job ID: <code>${job.id.slice(0, 8)}</code>\n` +
    `Use /job ${job.id.slice(0, 8)} to check progress.`,
    { parse_mode: 'HTML' }
  );
}
