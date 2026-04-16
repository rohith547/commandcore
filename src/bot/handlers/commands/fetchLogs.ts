import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { getCallerInfo } from '../../middleware/auth';

export async function handleFetchLogs(ctx: Context): Promise<void> {
  const { telegramId } = getCallerInfo(ctx);
  const correlationId = (ctx as Context & { correlationId?: string }).correlationId;

  const job = await jobService.createJob({
    actionType: 'fetch_logs',
    triggeredBy: telegramId,
    correlationId,
    input: { limit: 20 },
  });

  await ctx.reply(
    `📋 <b>Fetching logs...</b>\n\n` +
    `Job ID: <code>${job.id.slice(0, 8)}</code>\n` +
    `Use /job ${job.id.slice(0, 8)} to see results.`,
    { parse_mode: 'HTML' }
  );
}
