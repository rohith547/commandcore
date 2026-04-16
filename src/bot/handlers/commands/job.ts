import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { formatJobSummary } from '../../../utils/format';

export async function handleJob(ctx: Context): Promise<void> {
  const rawId = (ctx.match as string | undefined)?.trim();

  if (!rawId) {
    await ctx.reply('❌ Usage: /job &lt;job-id&gt;\n\nUse /jobs to see recent job IDs.', { parse_mode: 'HTML' });
    return;
  }

  // Accept short IDs (first 8 chars) - do a prefix search
  let job = await jobService.getJob(rawId);

  if (!job && rawId.length >= 8) {
    const allJobs = await jobService.listJobs({ limit: 50 });
    job = allJobs.find((j) => j.id.startsWith(rawId)) ?? null;
  }

  if (!job) {
    await ctx.reply(`❌ Job <code>${rawId}</code> not found.`, { parse_mode: 'HTML' });
    return;
  }

  const message = formatJobSummary(job);
  await ctx.reply(message, { parse_mode: 'HTML' });
}
