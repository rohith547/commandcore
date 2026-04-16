import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { formatJobLine } from '../../../utils/format';
import { type JobStatus } from '../../../jobs/types';

const VALID_STATUSES = new Set<JobStatus>(['queued', 'running', 'success', 'failed', 'cancelled']);

export async function handleJobs(ctx: Context): Promise<void> {
  const args = ctx.match as string | undefined;
  const statusArg = args?.trim().toLowerCase();
  const status = statusArg && VALID_STATUSES.has(statusArg as JobStatus) ? (statusArg as JobStatus) : undefined;

  const jobs = await jobService.listJobs({ status, limit: 10 });

  if (jobs.length === 0) {
    const filterLabel = status ? ` with status "${status}"` : '';
    await ctx.reply(`📋 No jobs found${filterLabel}.`, { parse_mode: 'HTML' });
    return;
  }

  const title = status ? `📋 <b>Jobs — ${status}</b>` : '📋 <b>Recent Jobs</b>';
  const lines = jobs.map((j) => formatJobLine(j)).join('\n');

  await ctx.reply(
    `${title}\n\n${lines}\n\n<i>Use /job &lt;id&gt; for details</i>`,
    { parse_mode: 'HTML' }
  );
}
