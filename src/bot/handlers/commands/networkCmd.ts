import { type Context } from 'grammy';
import { exec } from 'child_process';
import { promisify } from 'util';
import { escapeHtml } from '../../../utils/format';

const execAsync = promisify(exec);

interface Device {
  ip: string;
  mac: string;
  hostname: string;
}

async function scanNetwork(): Promise<Device[]> {
  try {
    const { stdout } = await execAsync('arp -a 2>/dev/null', { timeout: 10000 });
    const devices: Device[] = [];
    for (const line of stdout.split('\n')) {
      const match = line.match(/^(\S+)\s+\(([^)]+)\)\s+at\s+([0-9a-f:]+)/i);
      if (match) {
        devices.push({ hostname: match[1], ip: match[2], mac: match[3] });
      }
    }
    return devices;
  } catch {
    return [];
  }
}

export async function handleScan(ctx: Context): Promise<void> {
  await ctx.reply('🔍 Scanning LAN… (may take a moment)', { parse_mode: 'HTML' });
  await ctx.replyWithChatAction('typing');

  const devices = await scanNetwork();

  if (devices.length === 0) {
    await ctx.reply('⚠️ No devices found (or <code>arp</code> not available)', { parse_mode: 'HTML' });
    return;
  }

  const lines = [`📡 <b>LAN Devices (${devices.length})</b>\n`];
  for (const d of devices) {
    lines.push(`• <b>${escapeHtml(d.ip)}</b>  <code>${escapeHtml(d.mac)}</code>  <i>${escapeHtml(d.hostname)}</i>`);
  }
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}
