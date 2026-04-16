import { prisma } from '../db/client';

export interface ExpenseRecord {
  id: string;
  amount: number;
  category: string;
  note: string | null;
  userId: string;
  createdAt: Date;
}

export async function logExpense(amount: number, category: string, note: string | undefined, userId: string): Promise<ExpenseRecord> {
  return prisma.expense.create({ data: { amount, category: category.toLowerCase(), note: note ?? null, userId } }) as Promise<ExpenseRecord>;
}

export interface BudgetSummary {
  month: string;
  total: number;
  byCategory: Array<{ category: string; total: number; count: number }>;
}

export async function getBudget(userId: string, year?: number, month?: number): Promise<BudgetSummary> {
  const now = new Date();
  const y = year ?? now.getFullYear();
  const m = month ?? now.getMonth() + 1;

  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 1);

  const expenses = await prisma.expense.findMany({
    where: { userId, createdAt: { gte: start, lt: end } },
  }) as ExpenseRecord[];

  const byCategory: Record<string, { total: number; count: number }> = {};
  let total = 0;
  for (const e of expenses) {
    total += e.amount;
    if (!byCategory[e.category]) byCategory[e.category] = { total: 0, count: 0 };
    byCategory[e.category].total += e.amount;
    byCategory[e.category].count++;
  }

  const monthName = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  return {
    month: monthName,
    total,
    byCategory: Object.entries(byCategory)
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.total - a.total),
  };
}
