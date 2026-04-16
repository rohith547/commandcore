import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { getCallerInfo } from '../../middleware/auth';

export async function handleRunAiTask(ctx: Context): Promise<void> {
  const prompt = (ctx.match as string | undefined)?.trim();

  if (!prompt) {
    await ctx.reply(
      '❌ <b>Usage:</b> /run_ai_task &lt;your prompt&gt;\n\n' +
      '<b>Example:</b> /run_ai_task summarize recent failures',
      { parse_mode: 'HTML' }
    );
    return;
  }

  const { telegramId } = getCallerInfo(ctx);
  const correlationId = (ctx as Context & { correlationId?: string }).correlationId;

  const job = await jobService.createJob({
    actionType: 'run_ai_task',
    triggeredBy: telegramId,
    correlationId,
    input: { prompt },
  });

  await ctx.reply(
    `🤖 <b>AI task queued</b>\n\n` +
    `Prompt: <i>${prompt.slice(0, 100)}${prompt.length > 100 ? '...' : ''}</i>\n\n` +
    `Job ID: <code>${job.id.slice(0, 8)}</code>\n` +
    `Use /job ${job.id.slice(0, 8)} to check progress.`,
    { parse_mode: 'HTML' }
  );
}
