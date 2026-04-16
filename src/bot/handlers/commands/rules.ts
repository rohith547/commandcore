import { type Context } from 'grammy';
import {
  listAlertRules, createAlertRule, deleteAlertRule, toggleAlertRule,
} from '../../../alertRules/service';

function getCallerId(ctx: Context): string {
  return String(ctx.from?.id ?? 'unknown');
}

export async function handleRules(ctx: Context): Promise<void> {
  const rules = await listAlertRules();
  if (rules.length === 0) {
    await ctx.reply(
      '📭 No alert rules yet.\n\nExample:\n<code>/addrule restart-on-crash severity=critical source=monitor action=run_health_check</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const lines = [`🔔 <b>Alert Rules (${rules.length})</b>\n`];
  for (const rule of rules) {
    const status = rule.enabled ? '✅' : '⏸️';
    const cond = JSON.parse(rule.conditionJson) as Record<string, string>;
    const condStr = Object.entries(cond).map(([k, v]) => `${k}=${v}`).join(', ');
    lines.push(
      `${status} <b>${rule.name}</b>\n   When: <i>${condStr}</i>\n   → ${rule.actionType}  (triggered ${rule.triggeredCount}×)`,
    );
  }
  lines.push('\n<i>/togglerule &lt;name&gt; · /delrule &lt;name&gt;</i>');

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleAddRule(ctx: Context): Promise<void> {
  const args = ctx.match?.toString().trim() ?? '';
  // Format: name [severity=X] [source=Y] [titleContains=Z] action=actionType
  const parts = args.split(/\s+/);
  if (parts.length < 3) {
    await ctx.reply(
      '❓ Usage:\n<code>/addrule name [severity=critical] [source=monitor] [titleContains=down] action=run_health_check</code>\n\n' +
      'All condition filters are optional. At least one required.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const name = parts[0];
  const kvPairs = parts.slice(1);
  const parsed: Record<string, string> = {};
  for (const kv of kvPairs) {
    const [k, v] = kv.split('=');
    if (k && v) parsed[k] = v;
  }

  const actionType = parsed['action'];
  if (!actionType) {
    await ctx.reply('❌ Missing <code>action=</code> parameter.', { parse_mode: 'HTML' });
    return;
  }

  const condition: Record<string, string> = {};
  if (parsed['severity']) condition['severity'] = parsed['severity'];
  if (parsed['source']) condition['source'] = parsed['source'];
  if (parsed['titleContains']) condition['titleContains'] = parsed['titleContains'];

  if (Object.keys(condition).length === 0) {
    await ctx.reply('❌ Add at least one condition: <code>severity=</code>, <code>source=</code>, or <code>titleContains=</code>', { parse_mode: 'HTML' });
    return;
  }

  try {
    const rule = await createAlertRule(name, condition, actionType, getCallerId(ctx));
    const condStr = Object.entries(condition).map(([k, v]) => `${k}=${v}`).join(', ');
    await ctx.reply(
      `🔔 Alert rule created!\n\n<b>${rule.name}</b>\nWhen: <i>${condStr}</i>\nAction: <code>${rule.actionType}</code>`,
      { parse_mode: 'HTML' },
    );
  } catch (err) {
    await ctx.reply(`❌ ${(err as Error).message}`, { parse_mode: 'HTML' });
  }
}

export async function handleDelRule(ctx: Context): Promise<void> {
  const name = ctx.match?.toString().trim();
  if (!name) {
    await ctx.reply('❓ Usage: <code>/delrule name</code>', { parse_mode: 'HTML' });
    return;
  }
  const rule = await deleteAlertRule(name);
  if (!rule) {
    await ctx.reply(`❌ Rule <b>${name}</b> not found.`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply(`🗑️ Deleted rule: <b>${name}</b>`, { parse_mode: 'HTML' });
}

export async function handleToggleRule(ctx: Context): Promise<void> {
  const name = ctx.match?.toString().trim();
  if (!name) {
    await ctx.reply('❓ Usage: <code>/togglerule name</code>', { parse_mode: 'HTML' });
    return;
  }
  const rule = await toggleAlertRule(name);
  if (!rule) {
    await ctx.reply(`❌ Rule <b>${name}</b> not found.`, { parse_mode: 'HTML' });
    return;
  }
  const state = rule.enabled ? '✅ Enabled' : '⏸️ Paused';
  await ctx.reply(`${state}: <b>${name}</b>`, { parse_mode: 'HTML' });
}
