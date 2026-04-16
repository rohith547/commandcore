import { prisma } from '../db/client';
import { createLogger } from '../logger';
import { getAIProvider } from '../ai/provider';

const log = createLogger('tasks');

export interface Task {
  id: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  createdBy: string;
  createdAt: Date;
  completedAt: Date | null;
}

const PRIORITY_EMOJI: Record<string, string> = {
  high: '🔴',
  medium: '🟡',
  low: '🟢',
};

export function priorityEmoji(priority: string): string {
  return PRIORITY_EMOJI[priority] ?? '🟡';
}

async function classifyTask(title: string): Promise<{ category: string; priority: string }> {
  try {
    const ai = getAIProvider();
    if (!ai.isAvailable()) return { category: 'general', priority: 'medium' };

    const result = await ai.complete(
      `Classify this task for a personal productivity system. Reply with ONLY a JSON object, nothing else.
Task: "${title}"
Return: { "category": "<one of: work, personal, health, finance, learning, shopping, home, other>", "priority": "<one of: high, medium, low>" }
Rules:
- high: urgent, deadline-sensitive, health/safety, money at risk
- medium: important but not urgent
- low: nice-to-do, someday
Only return the JSON.`,
      { maxTokens: 60, temperature: 0.2 }
    );

    const parsed = JSON.parse(result.text.trim()) as { category?: string; priority?: string };
    const category = parsed.category ?? 'general';
    const priority = ['high', 'medium', 'low'].includes(parsed.priority ?? '') ? parsed.priority! : 'medium';
    return { category, priority };
  } catch (err) {
    log.warn({ err }, 'AI classification failed, using defaults');
    return { category: 'general', priority: 'medium' };
  }
}

export async function createTask(title: string, telegramId: string): Promise<Task> {
  const { category, priority } = await classifyTask(title.trim());
  const task = await prisma.task.create({
    data: { title: title.trim(), category, priority, createdBy: telegramId },
  });
  log.info({ taskId: task.id, title, category, priority }, 'Task created');
  return task;
}

export async function getPendingTasks(telegramId: string): Promise<Task[]> {
  const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const tasks = await prisma.task.findMany({
    where: { createdBy: telegramId, status: 'pending' },
    orderBy: { createdAt: 'asc' },
  });
  return tasks.sort((a, b) =>
    (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1)
  );
}

export async function completeTask(index: number, telegramId: string): Promise<Task | null> {
  const tasks = await getPendingTasks(telegramId);
  const task = tasks[index - 1];
  if (!task) return null;

  const updated = await prisma.task.update({
    where: { id: task.id },
    data: { status: 'done', completedAt: new Date() },
  });
  log.info({ taskId: task.id }, 'Task completed');
  return updated;
}

export async function deleteTask(index: number, telegramId: string): Promise<Task | null> {
  const tasks = await getPendingTasks(telegramId);
  const task = tasks[index - 1];
  if (!task) return null;

  await prisma.task.delete({ where: { id: task.id } });
  log.info({ taskId: task.id }, 'Task deleted');
  return task;
}

export async function getPendingCount(telegramId: string): Promise<number> {
  return prisma.task.count({ where: { createdBy: telegramId, status: 'pending' } });
}

export async function getPendingByCategory(telegramId: string): Promise<Record<string, { count: number; hasHigh: boolean }>> {
  const tasks = await getPendingTasks(telegramId);
  const result: Record<string, { count: number; hasHigh: boolean }> = {};
  for (const t of tasks) {
    const entry = result[t.category] ?? { count: 0, hasHigh: false };
    entry.count++;
    if (t.priority === 'high') entry.hasHigh = true;
    result[t.category] = entry;
  }
  return result;
}
