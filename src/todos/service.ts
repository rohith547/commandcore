import { prisma } from '../db/client';
import { parseDateTime } from '../utils/dateParser';

export interface TodoItem {
  id: string;
  title: string;
  notes: string | null;
  priority: string;
  status: string;
  dueDate: Date | null;
  category: string | null;
  userId: string;
  completedAt: Date | null;
  createdAt: Date;
}

// Parse natural language todo text:
// "buy groceries due friday high" → { title: "buy groceries", dueDate: <friday>, priority: "high" }
// "call insurance" → { title: "call insurance" }
// "kids birthday order cake" → { title: "kids birthday order cake", category: "kids" }
export function parseTodoText(text: string): {
  title: string;
  dueDate: Date | null;
  priority: string;
  category: string | null;
  notes: string | null;
} {
  let remaining = text.trim();
  let priority = 'normal';
  let dueDate: Date | null = null;
  let category: string | null = null;
  let notes: string | null = null;

  // Extract priority keywords
  if (/\burgent\b/i.test(remaining)) { priority = 'urgent'; remaining = remaining.replace(/\burgent\b/gi, '').trim(); }
  else if (/\bhigh\b|\b!!\b/i.test(remaining)) { priority = 'high'; remaining = remaining.replace(/\bhigh\b|\b!!\b/gi, '').trim(); }
  else if (/\blow\b/i.test(remaining)) { priority = 'low'; remaining = remaining.replace(/\blow\b/gi, '').trim(); }

  // Extract "due <date>" or "by <date>" or "on <date>"
  const dueMatch = remaining.match(/\b(?:due|by|on)\s+(.+?)(?:\s+(?:high|low|urgent|normal)|$)/i);
  if (dueMatch) {
    const parsed = parseDateTime(dueMatch[1]);
    if (parsed) {
      dueDate = parsed;
      remaining = remaining.replace(dueMatch[0], '').trim();
    }
  }
  // Also try chrono on the whole text as fallback
  if (!dueDate) {
    const parsed = parseDateTime(remaining);
    if (parsed && parsed > new Date()) {
      dueDate = parsed;
      // Remove the date part from title using chrono
    }
  }

  // Detect category from keywords
  const categoryMap: Record<string, string[]> = {
    kids:    ['kids', 'kid', 'child', 'children', 'son', 'daughter', 'school', 'birthday'],
    work:    ['work', 'office', 'meeting', 'client', 'boss', 'project', 'deadline'],
    health:  ['doctor', 'dentist', 'medicine', 'health', 'gym', 'workout', 'hospital'],
    home:    ['home', 'house', 'clean', 'groceries', 'grocery', 'shopping', 'repair', 'plumber'],
    finance: ['pay', 'bill', 'invoice', 'bank', 'insurance', 'tax', 'rent', 'mortgage'],
  };
  for (const [cat, keywords] of Object.entries(categoryMap)) {
    if (keywords.some(k => remaining.toLowerCase().includes(k))) {
      category = cat;
      break;
    }
  }

  // Extract notes after "--"
  const notesMatch = remaining.match(/\s+--\s+(.+)$/);
  if (notesMatch) {
    notes = notesMatch[1];
    remaining = remaining.replace(notesMatch[0], '').trim();
  }

  return { title: remaining, dueDate, priority, category, notes };
}

export async function addTodo(text: string, userId: string): Promise<TodoItem> {
  const parsed = parseTodoText(text);
  return prisma.todo.create({
    data: {
      title: parsed.title,
      notes: parsed.notes,
      priority: parsed.priority,
      dueDate: parsed.dueDate,
      category: parsed.category,
      userId,
      status: 'pending',
    },
  }) as Promise<TodoItem>;
}

export async function listTodos(userId: string, filter?: 'all' | 'done' | 'today' | 'overdue' | string): Promise<TodoItem[]> {
  const now = new Date();
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

  let where: Record<string, unknown> = { userId };

  if (filter === 'done') {
    where = { userId, status: 'done' };
  } else if (filter === 'today') {
    where = { userId, status: 'pending', dueDate: { gte: todayStart, lte: todayEnd } };
  } else if (filter === 'overdue') {
    where = { userId, status: 'pending', dueDate: { lt: now } };
  } else if (filter && filter !== 'all') {
    // filter by category
    where = { userId, status: 'pending', category: filter };
  } else {
    where = { userId, status: 'pending' };
  }

  return prisma.todo.findMany({
    where,
    orderBy: [
      { priority: 'desc' },
      { dueDate: 'asc' },
      { createdAt: 'asc' },
    ],
  }) as Promise<TodoItem[]>;
}

export async function completeTodo(idOrNum: string, userId: string): Promise<TodoItem | null> {
  // Accept short ID (first 6 chars) or numeric index
  const todos = await listTodos(userId);
  let todo: TodoItem | null = null;

  const num = parseInt(idOrNum, 10);
  if (!isNaN(num) && num >= 1 && num <= todos.length) {
    todo = todos[num - 1] ?? null;
  } else {
    todo = todos.find(t => t.id.startsWith(idOrNum)) ?? null;
  }

  if (!todo) return null;

  return prisma.todo.update({
    where: { id: todo.id },
    data: { status: 'done', completedAt: new Date() },
  }) as Promise<TodoItem>;
}

export async function deleteTodo(idOrNum: string, userId: string): Promise<boolean> {
  const todos = await listTodos(userId, 'all');
  let todo: TodoItem | null = null;
  const num = parseInt(idOrNum, 10);
  if (!isNaN(num) && num >= 1 && num <= todos.length) {
    todo = todos[num - 1] ?? null;
  } else {
    todo = todos.find(t => t.id.startsWith(idOrNum)) ?? null;
  }
  if (!todo) return false;
  await prisma.todo.delete({ where: { id: todo.id } });
  return true;
}

export async function getTodoStats(userId: string): Promise<{ pending: number; done: number; overdue: number; dueToday: number }> {
  const now = new Date();
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const [pending, done, overdue, dueToday] = await Promise.all([
    prisma.todo.count({ where: { userId, status: 'pending' } }),
    prisma.todo.count({ where: { userId, status: 'done' } }),
    prisma.todo.count({ where: { userId, status: 'pending', dueDate: { lt: now } } }),
    prisma.todo.count({ where: { userId, status: 'pending', dueDate: { gte: todayStart, lte: todayEnd } } }),
  ]);
  return { pending, done, overdue, dueToday };
}
