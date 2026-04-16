import { type Context } from 'grammy';
import { statSync } from 'fs';
import { join } from 'path';
import { isGmailConnected } from '../../../email/auth';

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const parts: string[] = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

async function pingOllama(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('http://localhost:11434/api/version', { signal: controller.signal });
    clearTimeout(timeout);
    return res.ok;
  } catch {
    return false;
  }
}

function countBackups(): number {
  try {
    const { readdirSync } = require('fs');
    const backupDir = join(process.cwd(), 'backups');
    const files = readdirSync(backupDir) as string[];
    return files.filter((f: string) => f.endsWith('.db')).length;
  } catch {
    return 0;
  }
}

function getDbSize(): string {
  try {
    const dbPath = join(process.cwd(), 'prisma', 'commandcore.db');
    const stat = statSync(dbPath);
    return formatBytes(stat.size);
  } catch {
    return 'N/A';
  }
}

export async function handlePiStatusCommand(ctx: Context): Promise<void> {
  await ctx.replyWithChatAction('typing');

  const nodeVersion = process.version;
  const uptimeSeconds = process.uptime();
  const now = new Date().toLocaleString();
  const dbSize = getDbSize();
  const backupCount = countBackups();
  const [ollamaOnline, gmailConnected] = await Promise.all([pingOllama(), isGmailConnected()]);

  const lines = [
    `🖥️ <b>Pi Status</b>`,
    ``,
    `📦 <b>Node:</b> ${nodeVersion}`,
    `⏱️ <b>Uptime:</b> ${formatUptime(uptimeSeconds)}`,
    `🕐 <b>Time:</b> ${now}`,
    `💾 <b>DB Size:</b> ${dbSize}`,
    `🗄️ <b>Backups:</b> ${backupCount} files`,
    ``,
    `🤖 <b>Ollama:</b> ${ollamaOnline ? '✅ Online' : '❌ Offline'}`,
    `📧 <b>Gmail:</b> ${gmailConnected ? '✅ Connected' : '❌ Not connected'}`,
  ];

  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
