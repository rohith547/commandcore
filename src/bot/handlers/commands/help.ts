import { type Context } from 'grammy';

export async function handleHelp(ctx: Context): Promise<void> {
  await ctx.reply(
    `<b>CommandCore — Available Commands</b>\n\n` +
    `<b>📊 Status &amp; Info</b>\n` +
    `/health — System health check\n` +
    `/status — Full system overview\n` +
    `/settings — View current config\n` +
    `/summary — AI daily digest\n\n` +
    `<b>⚙️ Actions</b>\n` +
    `/run_health_check — Run a health check job\n` +
    `/run_ai_task &lt;prompt&gt; — Run an AI task\n` +
    `/fetch_logs — Fetch recent logs\n` +
    `/send_test_alert — Send a test alert\n` +
    `/weather [city] — Current weather (default: Little Elm)\n` +
    `/appstatus — Check all Pi apps are running\n\n` +
    `<b>📋 Tasks</b>\n` +
    `/task &lt;title&gt; — Add a new task\n` +
    `/tasks — View all pending tasks\n` +
    `/deltask &lt;number&gt; — Delete a task\n\n` +
    `<b>✅ Todos</b>\n` +
    `/todo add &lt;task&gt; [due &lt;date&gt;] [high|urgent] — Add a todo\n` +
    `/todos — List all pending todos\n` +
    `/done &lt;number&gt; — Mark todo complete\n` +
    `/todo today — Due today\n` +
    `/todo overdue — Overdue items\n` +
    `/todo kids|work|health|home|finance — Filter by category\n` +
    `/todo stats — Summary\n\n` +
    `<b>⏰ Cron Jobs</b>\n` +
    `/crons — List all cron jobs\n` +
    `/addcron name "schedule" action — Schedule recurring action\n` +
    `/delcron &lt;name&gt; — Delete cron job\n` +
    `/togglecron &lt;name&gt; — Enable/disable cron job\n\n` +
    `<b>🔔 Alert Rules</b>\n` +
    `/rules — List alert→action rules\n` +
    `/addrule name [severity=X] [source=Y] action=Z — Add rule\n` +
    `/delrule &lt;name&gt; — Delete rule\n` +
    `/togglerule &lt;name&gt; — Enable/disable rule\n\n` +
    `<b>🔗 Webhooks</b>\n` +
    `/webhooks — Recent webhook events\n\n` +
    `<b>🛠️ System Actions</b>\n` +
    `/restart &lt;service&gt; [pm2|systemd] — Restart a service\n` +
    `/deploy &lt;path&gt; [branch] [service] — Pull, build & deploy\n` +
    `/cleanup [days] — Remove old jobs/logs (default: 30d)\n` +
    `/sendfile &lt;path&gt; [caption] — Send a file via Telegram\n` +
    `/deadjobs — View dead letter queue\n` +
    `/retry_job &lt;id&gt; — Re-queue a dead job\n\n` +
    `<b>📡 Monitoring</b>\n` +
    `/sysmon — CPU, RAM, disk &amp; temp snapshot\n` +
    `/pings — List HTTP ping/uptime checks\n` +
    `/addping &lt;name&gt; &lt;url&gt; [interval] — Add a ping check\n` +
    `/delping &lt;name&gt; — Remove a ping check\n` +
    `/toggleping &lt;name&gt; — Pause/resume a ping check\n\n` +
    `<b>⏰ Reminders</b>\n` +
    `/remind &lt;time&gt; &lt;message&gt; — Set a reminder\n` +
    `/reminders — List pending reminders\n` +
    `/delreminder &lt;id&gt; — Delete a reminder\n\n` +
    `<b>🔧 Safe Shell</b>\n` +
    `/cmds — List registered safe commands\n` +
    `/addcmd &lt;name&gt; "&lt;cmd&gt;" [desc] — Register a command\n` +
    `/delcmd &lt;name&gt; — Remove a command\n` +
    `/runcmd &lt;name&gt; [args] — Run a command\n\n` +
    `<b>📝 Notes &amp; Tasks</b>\n` +
    `/note &lt;text&gt; — save a quick note\n` +
    `/notes — list all notes\n` +
    `/delnote &lt;id&gt; — delete a note\n\n` +
    `<b>⏱️ Time Tracker</b>\n` +
    `/work &lt;project&gt; — start a timer\n` +
    `/stopwork — stop current timer\n` +
    `/timelog — view time log\n\n` +
    `<b>💸 Expenses</b>\n` +
    `/spend &lt;amount&gt; &lt;category&gt; — log an expense\n` +
    `/budget [month] — monthly summary\n\n` +
    `<b>🔐 Vault</b>\n` +
    `/vault set/get/list/del — encrypted secret storage\n\n` +
    `<b>📋 Clipboard</b>\n` +
    `/clip save/list/get/del — save &amp; retrieve snippets\n\n` +
    `<b>📁 Files</b>\n` +
    `/ls [path] — browse directories\n` +
    `/getfile &lt;path&gt; — download a file\n` +
    `/logtail &lt;file&gt; [n] — tail a log file\n\n` +
    `<b>🐳 Docker</b>\n` +
    `/containers — list all containers\n` +
    `/dstart/dstop &lt;name&gt; — start/stop container\n` +
    `/dlogs &lt;name&gt; [n] — container logs\n\n` +
    `<b>🌐 Network</b>\n` +
    `/scan — list LAN devices\n\n` +
    `<b>📰 RSS Feeds</b>\n` +
    `/addfeed &lt;name&gt; &lt;url&gt; — subscribe to RSS\n` +
    `/feeds — list feeds\n` +
    `/delfeed &lt;name&gt; — unsubscribe\n\n` +
    `<b>📊 Price Alerts</b>\n` +
    `/watch &lt;symbol&gt; &lt;price&gt; [above|below] — price alert\n` +
    `/watchlist — list alerts\n` +
    `/unwatch &lt;symbol&gt; — remove alert\n\n` +
    `<b>🔍 Process Monitor</b>\n` +
    `/watchproc &lt;name&gt; "&lt;pattern&gt;" — watch a process\n` +
    `/procs — list watched processes\n` +
    `/delproc &lt;name&gt; — stop watching\n\n` +
    `<b>📧 Email &amp; Contacts</b>\n` +
    `/emailauth — connect Gmail (one-time setup)\n` +
    `/email &lt;contact&gt; &lt;what to say&gt; — AI drafts &amp; sends\n` +
    `/inbox — check unread emails (with message IDs)\n` +
    `/emailread &lt;id&gt; — read full email + AI summary\n` +
    `/emailreply &lt;id&gt; &lt;text&gt; — reply to an email\n` +
    `/drafts — view unsent drafts\n` +
    `/contact add/list/del — manage contacts\n\n` +
    `<b>📅 Appointments</b>\n` +
    `/appointment &lt;task&gt; — add pending appointment (daily nag!)\n` +
    `/appointments — list all pending\n` +
    `/doneapp &lt;id&gt; — mark complete, stop nagging\n\n` +
    `<b>🗓️ Calendar</b>\n` +
    `/cal list — next 7 days of events\n` +
    `/cal add "dentist friday 3pm" — add an event\n` +
    `/cal delete &lt;id&gt; — remove an event\n\n` +
    `<b>🗄️ Backup</b>\n` +
    `/backup — run an immediate DB backup\n` +
    `/backups — list all backup files\n\n` +
    `<b>🖥️ System</b>\n` +
    `/pistatus — Pi health: node, uptime, DB size, Ollama &amp; Gmail status\n\n` +
    `<b>🧮 Calculator</b>\n` +
    `Just type math: 15% of 340, 2^10, 1920/16*9\n\n` +
    `<b>🤖 AI Companion</b>\n` +
    `Just type anything — I'll reply with AI!\n` +
    `🎙️ Send a <b>voice message</b> — transcribed &amp; executed!\n` +
    `<i>Ask me anything, get advice, brainstorm ideas...</i>\n\n` +
    `<b>⚙️ Jobs</b>\n` +
    `/jobs [status] — List jobs\n` +
    `/job &lt;id&gt; — Job detail\n` +
    `/cancel_job &lt;id&gt; — Cancel a queued job`,
    { parse_mode: 'HTML' }
  );
}
