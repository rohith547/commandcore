import { type Context } from 'grammy';
import { logExpense, getBudget } from '../../../expenses/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleSpend(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  const [amountStr, category, ...noteParts] = parts;
  const amount = parseFloat(amountStr);

  if (!amountStr || isNaN(amount) || amount <= 0 || !category) {
    await ctx.reply(
      '💸 <b>Log an expense</b>\n\nUsage: <code>/spend &lt;amount&gt; &lt;category&gt; [note]</code>\n\nExamples:\n<code>/spend 45.50 groceries Trader Joes</code>\n<code>/spend 12 coffee</code>\n<code>/spend 1200 rent monthly</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const note = noteParts.join(' ') || undefined;
  const expense = await logExpense(amount, category, note, userId(ctx));
  await ctx.reply(
    `💸 <b>Expense logged</b>\n$${amount.toFixed(2)} · <b>${expense.category}</b>${note ? `\n<i>${note}</i>` : ''}`,
    { parse_mode: 'HTML' },
  );
}

export async function handleBudget(ctx: Context): Promise<void> {
  const uid = userId(ctx);
  const parts = ctx.message?.text?.split(/\s+/).slice(1) ?? [];
  let year: number | undefined;
  let month: number | undefined;

  if (parts[0]) {
    // Accept "jan", "january", "2026-01", "1", etc.
    const monthNames = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const idx = monthNames.findIndex((m) => parts[0].toLowerCase().startsWith(m));
    if (idx >= 0) {
      month = idx + 1;
    } else {
      const n = parseInt(parts[0], 10);
      if (!isNaN(n) && n >= 1 && n <= 12) month = n;
    }
  }

  const summary = await getBudget(uid, year, month);

  if (summary.byCategory.length === 0) {
    await ctx.reply(`💰 <b>Budget: ${summary.month}</b>\n\nNo expenses logged.\n\nAdd one: <code>/spend 45 groceries</code>`, { parse_mode: 'HTML' });
    return;
  }

  const lines = [`💰 <b>Budget: ${summary.month}</b>\nTotal: <b>$${summary.total.toFixed(2)}</b>\n`];
  for (const c of summary.byCategory) {
    const pct = ((c.total / summary.total) * 100).toFixed(0);
    lines.push(`• <b>${c.category}</b>  $${c.total.toFixed(2)}  <i>${pct}% · ${c.count} items</i>`);
  }
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
