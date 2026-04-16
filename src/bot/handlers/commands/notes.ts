import { type Context } from 'grammy';
import { createNote, listNotes, deleteNote } from '../../../notes/service';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleNote(ctx: Context): Promise<void> {
  const text = ctx.message?.text?.replace(/^\/note\s*/i, '').trim();
  if (!text) {
    await ctx.reply('📝 Usage: <code>/note your note text here</code>', { parse_mode: 'HTML' });
    return;
  }
  const note = await createNote(text, userId(ctx));
  await ctx.reply(`📝 Note saved\n<i>${note.id.slice(0, 6)}</i>: ${text}`, { parse_mode: 'HTML' });
}

export async function handleNotes(ctx: Context): Promise<void> {
  const notes = await listNotes(userId(ctx));
  if (notes.length === 0) {
    await ctx.reply('📭 No notes yet.\n\nAdd one: <code>/note buy milk</code>', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📝 <b>Notes (${notes.length})</b>\n`];
  notes.forEach((n, i) => {
    lines.push(`${i + 1}. <code>${n.id.slice(0, 6)}</code> ${n.content}\n   <i>${n.createdAt.toLocaleDateString()}</i>`);
  });
  lines.push('\n<i>/delnote &lt;id&gt;</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleDelNote(ctx: Context): Promise<void> {
  const idPrefix = ctx.message?.text?.split(/\s+/)[1];
  if (!idPrefix) {
    await ctx.reply('Usage: <code>/delnote &lt;id&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  const notes = await listNotes(userId(ctx));
  const match = notes.find((n) => n.id.startsWith(idPrefix));
  if (!match) {
    await ctx.reply(`❌ Note not found: <code>${idPrefix}</code>`, { parse_mode: 'HTML' });
    return;
  }
  await deleteNote(match.id);
  await ctx.reply(`🗑️ Deleted: <i>${match.content.slice(0, 50)}</i>`, { parse_mode: 'HTML' });
}
