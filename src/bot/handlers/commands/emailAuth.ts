import { type Context } from 'grammy';
import { getAuthUrl, exchangeCode, isGmailConnected } from '../../../email/auth';

export async function handleEmailAuth(ctx: Context): Promise<void> {
  const connected = await isGmailConnected();
  if (connected) {
    await ctx.reply('✅ Gmail is already connected.\n\nUse /inbox to check emails or /email to draft one.\n\nTo reconnect, use /emailauth again.', { parse_mode: 'HTML' });
    return;
  }

  const url = getAuthUrl();
  if (!url) {
    await ctx.reply(
      '❌ Gmail OAuth not configured.\n\nAdd to your <code>.env</code>:\n<code>GOOGLE_CLIENT_ID=your_client_id</code>\n<code>GOOGLE_CLIENT_SECRET=your_client_secret</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  await ctx.reply(
    '🔐 <b>Connect Gmail</b>\n\n' +
    '1. Click this link to authorize:\n' +
    `<a href="${url}">Authorize Gmail Access</a>\n\n` +
    '2. After authorizing, Google will show you a code\n' +
    '3. Send it here: <code>/emailtoken &lt;code&gt;</code>',
    { parse_mode: 'HTML', link_preview_options: { is_disabled: true } },
  );
}

export async function handleEmailToken(ctx: Context): Promise<void> {
  const code = ctx.message?.text?.split(/\s+/)[1];
  if (!code) {
    await ctx.reply('Usage: <code>/emailtoken &lt;code from Google&gt;</code>', { parse_mode: 'HTML' });
    return;
  }

  await ctx.replyWithChatAction('typing');
  try { await ctx.deleteMessage(); } catch { /* no permission */ }

  const ok = await exchangeCode(code);
  if (ok) {
    await ctx.reply('✅ <b>Gmail connected!</b>\n\nYou can now:\n• <code>/inbox</code> — check unread emails\n• <code>/email &lt;contact&gt; &lt;description&gt;</code> — draft and send\n• <code>/drafts</code> — view unsent drafts', { parse_mode: 'HTML' });
  } else {
    await ctx.reply('❌ Failed to connect Gmail. The code may have expired.\n\nTry <code>/emailauth</code> again.', { parse_mode: 'HTML' });
  }
}
