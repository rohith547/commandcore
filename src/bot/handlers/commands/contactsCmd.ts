import { type Context } from 'grammy';
import { addContact, listContacts, deleteContact } from '../../../contacts/service';
import { escapeHtml } from '../../../utils/format';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

export async function handleContact(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/) ?? [];
  const subCmd = parts[1]?.toLowerCase();

  switch (subCmd) {
    case 'add': {
      const name = parts[2];
      const email = parts[3];
      const notes = parts.slice(4).join(' ') || undefined;
      if (!name || !email || !email.includes('@')) {
        await ctx.reply('Usage: <code>/contact add &lt;name&gt; &lt;email&gt; [notes]</code>\nExample: <code>/contact add dentist dr.smith@clinic.com</code>', { parse_mode: 'HTML' });
        return;
      }
      const contact = await addContact(name, email, userId(ctx), notes);
      await ctx.reply(`✅ Contact saved: <b>${escapeHtml(contact.name)}</b> → <code>${escapeHtml(contact.email)}</code>`, { parse_mode: 'HTML' });
      return;
    }
    case 'list':
    case 'ls': {
      const contacts = await listContacts(userId(ctx));
      if (contacts.length === 0) {
        await ctx.reply('📭 No contacts.\n\n<code>/contact add dentist dr.smith@clinic.com</code>', { parse_mode: 'HTML' });
        return;
      }
      const lines = [`👥 <b>Contacts (${contacts.length})</b>\n`];
      for (const c of contacts) {
        lines.push(`• <b>${escapeHtml(c.name)}</b>  <code>${escapeHtml(c.email)}</code>${c.notes ? `\n  <i>${escapeHtml(c.notes)}</i>` : ''}`);
      }
      await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      return;
    }
    case 'del':
    case 'delete':
    case 'rm': {
      const name = parts[2];
      if (!name) { await ctx.reply('Usage: <code>/contact del &lt;name&gt;</code>', { parse_mode: 'HTML' }); return; }
      const ok = await deleteContact(name, userId(ctx));
      await ctx.reply(ok ? `🗑️ Deleted: <b>${escapeHtml(name)}</b>` : `❌ Not found: <b>${escapeHtml(name)}</b>`, { parse_mode: 'HTML' });
      return;
    }
    default: {
      await ctx.reply(
        '👥 <b>Contacts</b>\n\n' +
        '<code>/contact add &lt;name&gt; &lt;email&gt;</code>\n' +
        '<code>/contact list</code>\n' +
        '<code>/contact del &lt;name&gt;</code>',
        { parse_mode: 'HTML' },
      );
    }
  }
}
