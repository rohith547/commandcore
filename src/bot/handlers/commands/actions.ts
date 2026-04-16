import { type Context } from 'grammy';
import { jobService } from '../../../jobs/service';
import { formatJobStatus } from '../../../utils/format';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleRestart(ctx: Context): Promise<void> {
  const args = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const service = args[0];
  const method = (args[1] === 'systemd' ? 'systemd' : 'pm2') as 'pm2' | 'systemd';

  if (!service) {
    await ctx.reply(
      '⚙️ <b>Restart a service</b>\n\n' +
      'Usage: <code>/restart &lt;service-name&gt; [pm2|systemd]</code>\n\n' +
      'Examples:\n' +
      '<code>/restart commandcore</code>\n' +
      '<code>/restart nginx systemd</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  await ctx.replyWithChatAction('typing');
  const job = await jobService.createJob({
    actionType: 'restart_service',
    triggeredBy: getCallerId(ctx),
    input: { service, method },
  });

  await ctx.reply(
    `🔄 Queued restart of <b>${service}</b> (${method})\nJob: <code>${job.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleDeploy(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const parts = text.split(/\s+/).slice(1);

  // Usage: /deploy <path> [branch] [restartService]
  const repoPath = parts[0];
  const branch = parts[1] ?? 'main';
  const restartService = parts[2];

  if (!repoPath) {
    await ctx.reply(
      '🚀 <b>Deploy code</b>\n\n' +
      'Usage: <code>/deploy &lt;repo-path&gt; [branch] [service-to-restart]</code>\n\n' +
      'Examples:\n' +
      '<code>/deploy /home/pi/myapp main commandcore</code>\n' +
      '<code>/deploy /home/pi/myapp develop</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  await ctx.replyWithChatAction('typing');
  const job = await jobService.createJob({
    actionType: 'deploy_code',
    triggeredBy: getCallerId(ctx),
    input: { repoPath, branch, restartService },
  });

  await ctx.reply(
    `🚀 Queued deploy of <b>${branch}</b> in <code>${repoPath}</code>\nJob: <code>${job.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleCleanup(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const days = parseInt(text.split(/\s+/)[1] ?? '30', 10);
  const olderThanDays = isNaN(days) || days < 1 ? 30 : Math.min(days, 365);

  await ctx.replyWithChatAction('typing');
  const job = await jobService.createJob({
    actionType: 'disk_cleanup',
    triggeredBy: getCallerId(ctx),
    input: { olderThanDays, cleanLogs: true, cleanOldJobs: true },
  });

  await ctx.reply(
    `🧹 Queued disk cleanup (jobs/logs older than <b>${olderThanDays} days</b>)\nJob: <code>${job.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleSendFile(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const parts = text.split(/\s+/);
  const filePath = parts[1];
  const caption = parts.slice(2).join(' ') || undefined;

  if (!filePath) {
    await ctx.reply(
      '📎 <b>Send a file</b>\n\n' +
      'Usage: <code>/sendfile &lt;path&gt; [caption]</code>\n\n' +
      'Example:\n' +
      '<code>/sendfile /var/log/app.log last 100 lines</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  await ctx.replyWithChatAction('upload_document');
  const job = await jobService.createJob({
    actionType: 'send_file',
    triggeredBy: getCallerId(ctx),
    input: { filePath, caption },
  });

  await ctx.reply(
    `📎 Queued file send: <code>${filePath}</code>\nJob: <code>${job.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}

export async function handleDeadJobs(ctx: Context): Promise<void> {
  const dead = await jobService.listJobs({ status: 'dead', limit: 10 });
  if (dead.length === 0) {
    await ctx.reply('✅ No dead jobs — everything ran successfully!');
    return;
  }

  const lines = [`💀 <b>Dead Jobs (${dead.length})</b>\n`];
  for (const job of dead) {
    lines.push(
      `${formatJobStatus(job.status)} <code>${job.id.slice(0, 8)}</code> <b>${job.actionType}</b>\n` +
      `   ❌ ${(job.errorMessage ?? 'unknown error').slice(0, 80)}\n` +
      `   <i>Retry: /retry_job ${job.id.slice(0, 8)}</i>`,
    );
  }

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleRetryJob(ctx: Context): Promise<void> {
  const jobIdPrefix = ctx.message?.text?.split(/\s+/)[1];
  if (!jobIdPrefix) {
    await ctx.reply('Usage: <code>/retry_job &lt;job-id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }

  await ctx.replyWithChatAction('typing');
  const result = await jobService.retryDeadJob(jobIdPrefix, getCallerId(ctx));
  if (!result) {
    await ctx.reply(`❌ Job <code>${jobIdPrefix}</code> not found or not in dead state.`, { parse_mode: 'HTML' });
    return;
  }

  await ctx.reply(
    `🔁 Re-queued dead job <code>${jobIdPrefix}</code>\nNew job: <code>${result.id.slice(0, 8)}</code>`,
    { parse_mode: 'HTML' },
  );
}
