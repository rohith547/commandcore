import { prisma } from '../db/client';
import { jobService } from '../jobs/service';
import { createLogger } from '../logger';

const log = createLogger('alertRules:service');

export interface AlertRuleCondition {
  severity?: string;
  source?: string;
  titleContains?: string;
}

export interface AlertRuleRecord {
  id: string;
  name: string;
  conditionJson: string;
  actionType: string;
  actionParams: string | null;
  enabled: boolean;
  triggeredCount: number;
  createdBy: string;
  createdAt: Date;
}

export async function listAlertRules(): Promise<AlertRuleRecord[]> {
  return prisma.alertRule.findMany({ orderBy: { createdAt: 'asc' } });
}

export async function createAlertRule(
  name: string,
  condition: AlertRuleCondition,
  actionType: string,
  createdBy: string,
  actionParams?: Record<string, unknown>,
): Promise<AlertRuleRecord> {
  const rule = await prisma.alertRule.create({
    data: {
      name,
      conditionJson: JSON.stringify(condition),
      actionType,
      actionParams: actionParams ? JSON.stringify(actionParams) : null,
      createdBy,
    },
  });
  log.info({ name, condition, actionType }, 'Alert rule created');
  return rule;
}

export async function deleteAlertRule(name: string): Promise<AlertRuleRecord | null> {
  const rule = await prisma.alertRule.findUnique({ where: { name } });
  if (!rule) return null;
  await prisma.alertRule.delete({ where: { name } });
  log.info({ name }, 'Alert rule deleted');
  return rule;
}

export async function toggleAlertRule(name: string): Promise<AlertRuleRecord | null> {
  const rule = await prisma.alertRule.findUnique({ where: { name } });
  if (!rule) return null;
  const updated = await prisma.alertRule.update({
    where: { name },
    data: { enabled: !rule.enabled },
  });
  log.info({ name, enabled: updated.enabled }, 'Alert rule toggled');
  return updated;
}

function matchesCondition(
  condition: AlertRuleCondition,
  alert: { severity: string; source?: string | null; title: string },
): boolean {
  if (condition.severity && condition.severity !== alert.severity) return false;
  if (condition.source && condition.source !== alert.source) return false;
  if (condition.titleContains && !alert.title.toLowerCase().includes(condition.titleContains.toLowerCase())) return false;
  return true;
}

export async function evaluateRules(alert: {
  severity: string;
  source?: string | null;
  title: string;
}): Promise<void> {
  const rules = await prisma.alertRule.findMany({ where: { enabled: true } });

  for (const rule of rules) {
    try {
      const condition = JSON.parse(rule.conditionJson) as AlertRuleCondition;
      if (!matchesCondition(condition, alert)) continue;

      log.info({ rule: rule.name, action: rule.actionType }, 'Alert rule triggered');
      const params = rule.actionParams ? (JSON.parse(rule.actionParams) as Record<string, unknown>) : {};
      await jobService.createJob({ actionType: rule.actionType, triggeredBy: `alert-rule:${rule.name}`, input: params });
      await prisma.alertRule.update({
        where: { id: rule.id },
        data: { triggeredCount: { increment: 1 } },
      });
    } catch (err) {
      log.error({ err, rule: rule.name }, 'Failed to evaluate alert rule');
    }
  }
}
