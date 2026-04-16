import { type Context } from 'grammy';
import {
  listCronJobs, createCronJob, deleteCronJob, toggleCronJob,
} from '../../../cron/service';
import { reloadCronJob, removeCronJob } from '../../../cron/runner';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleCrons(ctx: Context): Promise<void> {
  const jobs = await listCronJobs();
  if (jobs.length === 0) {
    await ctx.reply(
      '📭 No cron jobs yet.\n\nAdd one:\n<code>/addcron name "*/5 * * * *" run_health_check</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`⏰ <b>Cron Jobs (${jobs.length})</b>\n`];
  for (const job of jobs) {
    const status = job.enabled ? '✅' : '⏸️';
    const last = job.lastRunAt ? `last: ${job.lastRunAt.toLocaleTimeString()}` : 'never run';
    lines.push(`${status} <b>${job.name}</b>  <code>${job.schedule}</code>\n   → ${job.actionType}  <i>${last}</i>`);
  }
  lines.push('\n<i>/togglecron &lt;name&gt; · /delcron &lt;name&gt;</i>');

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleAddCron(ctx: Context): Promise<void> {
  const args = ctx.match?.toString().trim() ?? '';
  // Format: name "schedule" actionType
  const match = args.match(/^(\S+)\s+"([^"]+)"\s+(\S+)(?:\s+(.+))?$/);
  if (!match) {
    await ctx.reply(
      '❓ Usage:\n<code>/addcron name "*/5 * * * *" action_type</code>\n\n' +
      'Schedule is a standard cron expression.\nSee /settings for available actions.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const [, name, schedule, actionType] = match;
  try {
    const job = await createCronJob(name, schedule, actionType, getCallerId(ctx));
    reloadCronJob(job);
    await ctx.reply(
      `⏰ Cron job created!\n\n` +
      `<b>${job.name}</b>\nSchedule: <code>${job.schedule}</code>\nAction: <code>${job.actionType}</code>`,
      { parse_mode: 'HTML' },
    );
  } catch (err) {
    await ctx.reply(`❌ ${(err as Error).message}`, { parse_mode: 'HTML' });
  }
}

export async function handleDelCron(ctx: Context): Promise<void> {
  const name = ctx.match?.toString().trim();
  if (!name) {
    await ctx.reply('❓ Usage: <code>/delcron name</code>', { parse_mode: 'HTML' });
    return;
  }
  const job = await deleteCronJob(name);
  if (!job) {
    await ctx.reply(`❌ Cron job <b>${name}</b> not found.`, { parse_mode: 'HTML' });
    return;
  }
  removeCronJob(name);
  await ctx.reply(`🗑️ Deleted cron job: <b>${name}</b>`, { parse_mode: 'HTML' });
}

export async function handleToggleCron(ctx: Context): Promise<void> {
  const name = ctx.match?.toString().trim();
  if (!name) {
    await ctx.reply('❓ Usage: <code>/togglecron name</code>', { parse_mode: 'HTML' });
    return;
  }
  const job = await toggleCronJob(name);
  if (!job) {
    await ctx.reply(`❌ Cron job <b>${name}</b> not found.`, { parse_mode: 'HTML' });
    return;
  }
  reloadCronJob(job);
  const state = job.enabled ? '✅ Enabled' : '⏸️ Paused';
  await ctx.reply(`${state}: <b>${name}</b>`, { parse_mode: 'HTML' });
}
