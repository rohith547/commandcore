import { type ParsedCommand, type CommandName, type NaturalLanguageMapping } from './types';

const VALID_COMMANDS = new Set<CommandName>([
  '/start', '/help', '/health', '/status', '/jobs', '/job',
  '/run_health_check', '/run_ai_task', '/fetch_logs',
  '/send_test_alert', '/settings', '/cancel_job',
  '/summary', '/crons', '/rules', '/webhooks',
  '/restart', '/deploy', '/cleanup', '/sendfile', '/deadjobs', '/retry_job',
  '/sysmon', '/pings', '/addping', '/delping', '/toggleping',
  '/remind', '/reminders', '/delreminder',
  '/cmds', '/addcmd', '/delcmd', '/runcmd',
  '/note', '/notes', '/delnote', '/work', '/stopwork', '/timelog', '/spend', '/budget',
  '/vault', '/clip', '/ls', '/getfile', '/logtail', '/containers', '/dstart', '/dstop', '/dlogs',
  '/scan', '/feeds', '/addfeed', '/delfeed', '/togglefeed',
  '/watch', '/watchlist', '/unwatch', '/watchproc', '/procs', '/delproc',
  '/emailauth', '/emailtoken', '/email', '/drafts', '/inbox', '/emailread', '/emailreply',
  '/contact', '/appointment', '/appointments', '/doneapp', '/delapp',
  '/cal', '/backup', '/backups',
  '/pistatus',
  '/todo', '/todos', '/done',
]);

// Characters that could be used for injection attempts
const DANGEROUS_CHARS = /[;&|`$<>\\]/g;

const NL_MAPPINGS: NaturalLanguageMapping[] = [
  {
    patterns: [/run\s+health\s+check/i, /check\s+health/i, /health\s+check/i],
    commandName: '/run_health_check',
  },
  {
    patterns: [/show\s+failed\s+jobs/i, /list\s+failed/i, /failed\s+jobs/i],
    commandName: '/jobs',
    extractArgs: () => ['failed'],
  },
  {
    patterns: [/fetch\s+(latest\s+)?logs/i, /get\s+logs/i, /show\s+logs/i],
    commandName: '/fetch_logs',
  },
  {
    patterns: [/send\s+test\s+alert/i, /test\s+alert/i],
    commandName: '/send_test_alert',
  },
  {
    patterns: [/show\s+jobs/i, /list\s+jobs/i, /all\s+jobs/i],
    commandName: '/jobs',
  },
  {
    patterns: [/check\s+status/i, /show\s+status/i, /system\s+status/i],
    commandName: '/status',
  },
  {
    patterns: [/^help$/i, /what\s+can\s+you\s+do/i],
    commandName: '/help',
  },
  {
    patterns: [/daily\s+summary/i, /show\s+summary/i, /my\s+summary/i, /digest/i],
    commandName: '/summary',
  },
  {
    patterns: [/show\s+cron/i, /list\s+cron/i, /cron\s+jobs/i],
    commandName: '/crons',
  },
  {
    patterns: [/show\s+rules/i, /list\s+rules/i, /alert\s+rules/i],
    commandName: '/rules',
  },
  {
    patterns: [/show\s+webhooks/i, /list\s+webhooks/i, /recent\s+webhooks/i],
    commandName: '/webhooks',
  },
  {
    patterns: [/restart\s+(\S+)/i, /reboot\s+(\S+)/i],
    commandName: '/restart',
    extractArgs: (_match, text) => {
      const m = text.match(/(?:restart|reboot)\s+(\S+)/i);
      return m ? [m[1]] : [];
    },
  },
  {
    patterns: [/deploy(\s+code)?/i, /pull\s+and\s+deploy/i],
    commandName: '/deploy',
  },
  {
    patterns: [/clean(up)?\s*(disk|space|logs)?/i, /free\s+(up\s+)?disk/i],
    commandName: '/cleanup',
  },
  {
    patterns: [/dead\s+jobs/i, /show\s+dead/i, /failed\s+queue/i],
    commandName: '/deadjobs',
  },
  {
    patterns: [/system\s+(stats|status|monitor|resources)/i, /cpu\s+usage/i, /ram\s+usage/i, /disk\s+usage/i],
    commandName: '/sysmon',
  },
  {
    patterns: [/show\s+pings?/i, /list\s+pings?/i, /uptime\s+checks?/i],
    commandName: '/pings',
  },
  {
    patterns: [/show\s+reminders?/i, /list\s+reminders?/i, /my\s+reminders?/i],
    commandName: '/reminders',
  },
  {
    patterns: [/show\s+(safe\s+)?commands?/i, /list\s+(safe\s+)?commands?/i, /what\s+commands\s+can/i],
    commandName: '/cmds',
  },
  { patterns: [/my\s+notes?/i, /show\s+notes?/i, /list\s+notes?/i], commandName: '/notes' },
  { patterns: [/\btodo\b|\badd task\b/i], commandName: '/todo' },
  { patterns: [/\bmy todos\b|\bmy tasks\b|\bwhat.*todo\b/i], commandName: '/todos' },
  { patterns: [/time\s+log/i, /time\s+entries/i, /work\s+log/i], commandName: '/timelog' },
  { patterns: [/my\s+budget/i, /spending\s+this\s+month/i, /expenses?/i], commandName: '/budget' },
  { patterns: [/docker\s+(containers?|status)/i, /running\s+containers?/i], commandName: '/containers' },
  { patterns: [/scan\s+(network|lan|devices?)/i, /what.s\s+on\s+(my\s+)?network/i], commandName: '/scan' },
  { patterns: [/my\s+feeds?/i, /rss\s+feeds?/i, /news\s+feeds?/i], commandName: '/feeds' },
  { patterns: [/my\s+watchlist/i, /price\s+alerts?/i, /watching\s+prices?/i], commandName: '/watchlist' },
  { patterns: [/watched\s+processes?/i, /process\s+(monitor|watch)/i], commandName: '/procs' },
  { patterns: [/check\s+(my\s+)?inbox/i, /unread\s+emails?/i, /new\s+emails?/i], commandName: '/inbox' },
  { patterns: [/my\s+(pending\s+)?appointments?/i, /what\s+appointments?/i], commandName: '/appointments' },
  { patterns: [/unsent\s+drafts?/i, /my\s+email\s+drafts?/i], commandName: '/drafts' },
  { patterns: [/my\s+contacts?/i, /show\s+contacts?/i], commandName: '/contact' },
  { patterns: [/calendar|schedule|event/i], commandName: '/cal' },
];

export class CommandParser {
  isCommand(text: string): boolean {
    return text.trim().startsWith('/');
  }

  parse(text: string): ParsedCommand | null {
    const trimmed = text.trim();
    if (!trimmed.startsWith('/')) return null;

    // Extract command (up to first space or end)
    const spaceIdx = trimmed.indexOf(' ');
    const rawCommand = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);

    // Strip bot username suffix (e.g., /start@MyBot)
    const atIdx = rawCommand.indexOf('@');
    const commandPart = atIdx === -1 ? rawCommand : rawCommand.slice(0, atIdx);

    const command = commandPart.toLowerCase() as CommandName;
    if (!VALID_COMMANDS.has(command)) return null;

    const argsStr = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();
    const args = argsStr ? this.sanitizeArgs(argsStr.split(/\s+/)) : [];

    return { command, args, rawText: text };
  }

  parseNaturalLanguage(text: string): ParsedCommand | null {
    const trimmed = text.trim().toLowerCase();
    if (this.isCommand(text)) return null;

    for (const mapping of NL_MAPPINGS) {
      for (const pattern of mapping.patterns) {
        const match = trimmed.match(pattern);
        if (match) {
          const args = mapping.extractArgs ? mapping.extractArgs(match, text) : [];
          return {
            command: mapping.commandName,
            args: this.sanitizeArgs(args),
            rawText: text,
          };
        }
      }
    }

    return null;
  }

  sanitizeArgs(args: string[]): string[] {
    return args.map((arg) => arg.replace(DANGEROUS_CHARS, '').trim()).filter(Boolean);
  }
}

export const commandParser = new CommandParser();
