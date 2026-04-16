import { type Context } from 'grammy';
import { addTodo, listTodos, completeTodo, deleteTodo, getTodoStats, type TodoItem } from '../../../todos/service';
import { escapeHtml } from '../../../utils/format';

function userId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

function priorityEmoji(priority: string): string {
  switch (priority) {
    case 'urgent': return '🔴';
    case 'high':   return '🟠';
    case 'low':    return '⚪';
    default:       return '🔵';
  }
}

function categoryEmoji(category: string | null): string {
  switch (category) {
    case 'kids':    return '👶';
    case 'work':    return '💼';
    case 'health':  return '🏥';
    case 'home':    return '🏠';
    case 'finance': return '💰';
    default:        return '📌';
  }
}

function formatDueDate(dueDate: Date | null): string {
  if (!dueDate) return 'No due date';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const due = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());

  if (due < today) return 'Overdue ⚠️';
  if (due.getTime() === today.getTime()) return 'Today';
  if (due.getTime() === tomorrow.getTime()) return 'Tomorrow';
  return dueDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function buildTodoList(todos: TodoItem[], label: string): string {
  const lines = [`📋 <b>Your Todos (${todos.length} ${label})</b>\n`];
  todos.forEach((todo, i) => {
    lines.push(
      `${i + 1}. ${priorityEmoji(todo.priority)} ${categoryEmoji(todo.category)} ${escapeHtml(todo.title)}\n` +
      `   📅 ${formatDueDate(todo.dueDate)}`
    );
  });
  lines.push('\n<i>/done 1 to complete • /todo add &lt;task&gt; to add</i>');
  return lines.join('\n');
}

async function handleAddTodo(ctx: Context, text: string): Promise<void> {
  if (!text) {
    await ctx.reply(
      '📋 Usage: <code>/todo add buy groceries due friday high</code>',
      { parse_mode: 'HTML' }
    );
    return;
  }
  const uid = userId(ctx);
  const todo = await addTodo(text, uid);
  const pending = await listTodos(uid);

  await ctx.reply(
    `✅ <b>Todo added!</b>\n\n` +
    `${categoryEmoji(todo.category)} ${escapeHtml(todo.title)}\n` +
    `${todo.category ? escapeHtml(todo.category) : '📌'} category • ${priorityEmoji(todo.priority)} ${todo.priority}\n` +
    `📅 ${formatDueDate(todo.dueDate)}\n\n` +
    `You have ${pending.length} pending todo${pending.length !== 1 ? 's' : ''}`,
    { parse_mode: 'HTML' }
  );
}

async function handleListTodos(ctx: Context, filter: string): Promise<void> {
  const uid = userId(ctx);
  const todos = await listTodos(uid, filter);

  if (todos.length === 0) {
    const filterLabel = filter === 'all' ? 'pending' : filter;
    await ctx.reply(
      `📭 No ${filterLabel} todos.\n\nAdd one: <code>/todo add buy milk</code>`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  const label = filter === 'all' ? 'pending' : filter;
  await ctx.reply(buildTodoList(todos, label), { parse_mode: 'HTML' });
}

async function handleCompleteTodo(ctx: Context, idOrNum: string): Promise<void> {
  if (!idOrNum) {
    await ctx.reply('Usage: <code>/todo done &lt;number&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const uid = userId(ctx);
  const todo = await completeTodo(idOrNum, uid);
  if (!todo) {
    await ctx.reply(`❌ Todo not found: <code>${escapeHtml(idOrNum)}</code>`, { parse_mode: 'HTML' });
    return;
  }
  const stats = await getTodoStats(uid);
  await ctx.reply(
    `✅ Done: <i>${escapeHtml(todo.title)}</i>\n\n` +
    `${stats.pending} pending • ${stats.done} completed`,
    { parse_mode: 'HTML' }
  );
}

async function handleDeleteTodo(ctx: Context, idOrNum: string): Promise<void> {
  if (!idOrNum) {
    await ctx.reply('Usage: <code>/todo delete &lt;number&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const uid = userId(ctx);
  const deleted = await deleteTodo(idOrNum, uid);
  if (!deleted) {
    await ctx.reply(`❌ Todo not found: <code>${escapeHtml(idOrNum)}</code>`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply('🗑️ Todo deleted.', { parse_mode: 'HTML' });
}

async function handleStats(ctx: Context): Promise<void> {
  const uid = userId(ctx);
  const stats = await getTodoStats(uid);
  await ctx.reply(
    `📊 <b>Todo Stats</b>\n\n` +
    `⏳ Pending: <b>${stats.pending}</b>\n` +
    `✅ Completed: <b>${stats.done}</b>\n` +
    `📅 Due today: <b>${stats.dueToday}</b>\n` +
    `⚠️ Overdue: <b>${stats.overdue}</b>`,
    { parse_mode: 'HTML' }
  );
}

const KNOWN_CATEGORIES = new Set(['kids', 'work', 'health', 'home', 'finance']);

export async function handleTodoCommand(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const parts = text.replace(/^\/todo\s*/i, '').trim().split(/\s+/);
  const subcommand = (parts[0] ?? '').toLowerCase();
  const rest = parts.slice(1).join(' ').trim();

  switch (subcommand) {
    case 'add':
      return handleAddTodo(ctx, rest);
    case 'list':
    case '':
      return handleListTodos(ctx, 'all');
    case 'done':
      return handleCompleteTodo(ctx, rest);
    case 'delete':
    case 'del':
    case 'rm':
      return handleDeleteTodo(ctx, rest);
    case 'today':
      return handleListTodos(ctx, 'today');
    case 'overdue':
      return handleListTodos(ctx, 'overdue');
    case 'stats':
      return handleStats(ctx);
    default: {
      if (KNOWN_CATEGORIES.has(subcommand)) {
        return handleListTodos(ctx, subcommand);
      }
      await ctx.reply(
        `📋 <b>Todo Commands</b>\n\n` +
        `/todo add &lt;task&gt; — add a todo\n` +
        `/todos — list all pending\n` +
        `/done &lt;number&gt; — mark complete\n` +
        `/todo today — due today\n` +
        `/todo overdue — overdue items\n` +
        `/todo stats — summary\n` +
        `/todo kids|work|health|home|finance — filter by category`,
        { parse_mode: 'HTML' }
      );
    }
  }
}

export async function handleTodosCommand(ctx: Context): Promise<void> {
  const uid = userId(ctx);
  const todos = await listTodos(uid);

  if (todos.length === 0) {
    await ctx.reply(
      `📭 No pending todos.\n\nAdd one: <code>/todo add buy milk</code>`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  await ctx.reply(buildTodoList(todos, 'pending'), { parse_mode: 'HTML' });
}

export async function handleDoneCommand(ctx: Context): Promise<void> {
  const text = ctx.message?.text ?? '';
  const idOrNum = text.replace(/^\/done\s*/i, '').trim();

  if (!idOrNum) {
    await ctx.reply(
      `Usage: <code>/done &lt;number&gt;</code>\n\nUse /todos to see your list.`,
      { parse_mode: 'HTML' }
    );
    return;
  }

  const uid = userId(ctx);
  const todo = await completeTodo(idOrNum, uid);
  if (!todo) {
    await ctx.reply(`❌ Todo not found: <code>${escapeHtml(idOrNum)}</code>`, { parse_mode: 'HTML' });
    return;
  }
  const stats = await getTodoStats(uid);
  await ctx.reply(
    `✅ Done: <i>${escapeHtml(todo.title)}</i>\n\n` +
    `${stats.pending} pending • ${stats.done} completed`,
    { parse_mode: 'HTML' }
  );
}
