import { type Context } from 'grammy';
import { saveClip, listClips, deleteClip } from '../../../clipboard/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleClip(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/) ?? [];
  const subCmd = parts[1]?.toLowerCase();

  switch (subCmd) {
    case 'save':
    case 'add': {
      const content = parts.slice(2).join(' ');
      if (!content) {
        await ctx.reply('Usage: <code>/clip save &lt;text or URL&gt;</code>', { parse_mode: 'HTML' });
        return;
      }
      const clip = await saveClip(content, undefined, userId(ctx));
      await ctx.reply(`📋 Clipped: <code>${content.slice(0, 100)}</code>\n<i>ID: ${clip.id.slice(0, 6)}</i>`, { parse_mode: 'HTML' });
      return;
    }

    case 'list':
    case 'ls': {
      const clips = await listClips(userId(ctx));
      if (clips.length === 0) {
        await ctx.reply('📭 Clipboard is empty.\n\n<code>/clip save https://example.com</code>', { parse_mode: 'HTML' });
        return;
      }
      const lines = [`📋 <b>Clipboard (${clips.length})</b>\n`];
      clips.forEach((c, i) => {
        lines.push(`${i + 1}. <code>${c.id.slice(0, 6)}</code> ${c.content.slice(0, 80)}${c.content.length > 80 ? '…' : ''}`);
      });
      lines.push('\n<i>/clip get &lt;id&gt; · /clip del &lt;id&gt;</i>');
      await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      return;
    }

    case 'get': {
      const idPrefix = parts[2];
      if (!idPrefix) { await ctx.reply('Usage: <code>/clip get &lt;id&gt;</code>', { parse_mode: 'HTML' }); return; }
      const clips = await listClips(userId(ctx), 50);
      const match = clips.find((c) => c.id.startsWith(idPrefix));
      if (!match) { await ctx.reply(`❌ Not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' }); return; }
      await ctx.reply(`📋 <code>${match.content}</code>`, { parse_mode: 'HTML' });
      return;
    }

    case 'del':
    case 'rm': {
      const idPrefix = parts[2];
      if (!idPrefix) { await ctx.reply('Usage: <code>/clip del &lt;id&gt;</code>', { parse_mode: 'HTML' }); return; }
      const clips = await listClips(userId(ctx), 50);
      const match = clips.find((c) => c.id.startsWith(idPrefix));
      if (!match) { await ctx.reply(`❌ Not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' }); return; }
      await deleteClip(match.id);
      await ctx.reply(`🗑️ Deleted clip`, { parse_mode: 'HTML' });
      return;
    }

    default: {
      await ctx.reply(
        '📋 <b>Clipboard</b>\n\n' +
        '<code>/clip save &lt;text&gt;</code> — save text or URL\n' +
        '<code>/clip list</code> — view all clips\n' +
        '<code>/clip get &lt;id&gt;</code> — copy a clip\n' +
        '<code>/clip del &lt;id&gt;</code> — delete a clip',
        { parse_mode: 'HTML' },
      );
    }
  }
}
