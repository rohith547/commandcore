import { type Context } from 'grammy';
import { vaultSet, vaultGet, vaultList, vaultDelete } from '../../../vault/service';

export async function handleVault(ctx: Context): Promise<void> {
  const parts = ctx.message?.text?.split(/\s+/) ?? [];
  const subCmd = parts[1]?.toLowerCase();

  switch (subCmd) {
    case 'set': {
      const key = parts[2];
      const value = parts.slice(3).join(' ');
      if (!key || !value) {
        await ctx.reply('Usage: <code>/vault set &lt;key&gt; &lt;value&gt;</code>', { parse_mode: 'HTML' });
        return;
      }
      await vaultSet(key, value, String(ctx.from?.id ?? 'unknown'));
      // Delete the message containing the secret
      try { await ctx.deleteMessage(); } catch { /* no permission */ }
      await ctx.reply(`🔐 Vault: <b>${key}</b> saved (encrypted)`, { parse_mode: 'HTML' });
      return;
    }

    case 'get': {
      const key = parts[2];
      if (!key) {
        await ctx.reply('Usage: <code>/vault get &lt;key&gt;</code>', { parse_mode: 'HTML' });
        return;
      }
      const value = await vaultGet(key);
      if (!value) {
        await ctx.reply(`❌ No vault entry: <b>${key}</b>`, { parse_mode: 'HTML' });
        return;
      }
      const sent = await ctx.reply(`🔐 <b>${key}</b>\n<code>${value}</code>\n\n<i>⚠️ This message will be deleted in 30s</i>`, { parse_mode: 'HTML' });
      setTimeout(() => {
        ctx.api.deleteMessage(sent.chat.id, sent.message_id).catch(() => { /* ok */ });
      }, 30000);
      return;
    }

    case 'list': {
      const keys = await vaultList();
      if (keys.length === 0) {
        await ctx.reply('🔐 Vault is empty.\n\n<code>/vault set MY_KEY value</code>', { parse_mode: 'HTML' });
        return;
      }
      await ctx.reply(`🔐 <b>Vault Keys (${keys.length})</b>\n\n${keys.map((k) => `• <code>${k}</code>`).join('\n')}\n\n<i>Use /vault get &lt;key&gt; to retrieve</i>`, { parse_mode: 'HTML' });
      return;
    }

    case 'del':
    case 'delete':
    case 'rm': {
      const key = parts[2];
      if (!key) {
        await ctx.reply('Usage: <code>/vault del &lt;key&gt;</code>', { parse_mode: 'HTML' });
        return;
      }
      const ok = await vaultDelete(key);
      await ctx.reply(ok ? `🗑️ Deleted: <b>${key}</b>` : `❌ Not found: <b>${key}</b>`, { parse_mode: 'HTML' });
      return;
    }

    default: {
      await ctx.reply(
        '🔐 <b>Secrets Vault</b>\n\n' +
        '<code>/vault set &lt;key&gt; &lt;value&gt;</code> — store secret (encrypted)\n' +
        '<code>/vault get &lt;key&gt;</code> — retrieve (auto-deletes in 30s)\n' +
        '<code>/vault list</code> — show key names only\n' +
        '<code>/vault del &lt;key&gt;</code> — remove a secret',
        { parse_mode: 'HTML' },
      );
    }
  }
}
