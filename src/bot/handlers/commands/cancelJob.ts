import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';

export async function handleCancelJob(ctx: Context): Promise<void> {
  const rawId = (ctx.match as string | undefined)?.trim();

  if (!rawId) {
    await ctx.reply('❌ Usage: /cancel_job &lt;job-id&gt;', { parse_mode: 'HTML' });
    return;
  }

  // Try full ID first, then prefix search
  let cancelled = await jobService.cancelJob(rawId);

  if (!cancelled && rawId.length >= 8) {
    const jobs = await jobService.listJobs({ limit: 50 });
    const match = jobs.find((j) => j.id.startsWith(rawId));
    if (match) {
      cancelled = await jobService.cancelJob(match.id);
    }
  }

  if (cancelled) {
    await ctx.reply(`🚫 Job <code>${rawId}</code> has been cancelled.`, { parse_mode: 'HTML' });
  } else {
    await ctx.reply(
      `❌ Could not cancel job <code>${rawId}</code>.\n\nIt may not exist, or is already in a terminal state (success/failed/cancelled).`,
      { parse_mode: 'HTML' }
    );
  }
}
