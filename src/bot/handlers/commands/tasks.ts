import { type Context } from 'grammy';
import {
  createTask, getPendingTasks, completeTask, deleteTask, priorityEmoji,
} from '../../../tasks/service';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleTask(ctx: Context): Promise<void> {
  const input = ctx.match?.toString().trim();
  if (!input) {
    await ctx.reply(
      '❓ Usage: <code>/task buy groceries</code>\nI\'ll auto-categorize and prioritize it for you.',
      { parse_mode: 'HTML' }
    );
    return;
  }

  // Show typing while AI classifies
  await ctx.replyWithChatAction('typing');
  const task = await createTask(input, getCallerId(ctx));

  await ctx.reply(
    `${priorityEmoji(task.priority)} <b>${task.title}</b>\n` +
    `<i>${task.priority} priority · #${task.category}</i>\n\n` +
    `View all: /tasks`,
    { parse_mode: 'HTML' }
  );
}

export async function handleTasks(ctx: Context): Promise<void> {
  const telegramId = getCallerId(ctx);
  const tasks = await getPendingTasks(telegramId);

  if (tasks.length === 0) {
    await ctx.reply('🎉 No pending tasks! Add one:\n<code>/task call the dentist</code>', { parse_mode: 'HTML' });
    return;
  }

  const lines: string[] = [`📋 <b>Tasks (${tasks.length})</b> — sorted by priority\n`];
  tasks.forEach((t, i) => {
    lines.push(`${i + 1}. ${priorityEmoji(t.priority)} ${t.title}  <i>#${t.category}</i>`);
  });
  lines.push('\n<i>/done &lt;number&gt; · /deltask &lt;number&gt;</i>');

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleDone(ctx: Context): Promise<void> {
  const index = parseInt(ctx.match?.toString().trim() ?? '', 10);
  if (isNaN(index) || index < 1) {
    await ctx.reply('❓ Usage: <code>/done 1</code> (use number from /tasks)', { parse_mode: 'HTML' });
    return;
  }
  const task = await completeTask(index, getCallerId(ctx));
  if (!task) {
    await ctx.reply(`❌ Task #${index} not found. Check /tasks`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply(`✅ Done: <b>${task.title}</b> 🎉`, { parse_mode: 'HTML' });
}

export async function handleDelTask(ctx: Context): Promise<void> {
  const index = parseInt(ctx.match?.toString().trim() ?? '', 10);
  if (isNaN(index) || index < 1) {
    await ctx.reply('❓ Usage: <code>/deltask 1</code>', { parse_mode: 'HTML' });
    return;
  }
  const task = await deleteTask(index, getCallerId(ctx));
  if (!task) {
    await ctx.reply(`❌ Task #${index} not found. Check /tasks`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply(`🗑️ Deleted: <i>${task.title}</i>`, { parse_mode: 'HTML' });
}
