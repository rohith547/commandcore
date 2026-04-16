import { type Context } from 'grammy';
import { aiDraftEmail, listDrafts, sendDraft, deleteDraft, getInboxSummary, getInboxMessages, readEmail, summarizeEmail, replyToEmail } from '../../../email/service';
import { findContact } from '../../../contacts/service';
import { isGmailConnected } from '../../../email/auth';
import { escapeHtml } from '../../../utils/format';

function userId(ctx: Context): string { return String(ctx.from?.id ?? 'unknown'); }

async function requireGmail(ctx: Context): Promise<boolean> {
  const connected = await isGmailConnected();
  if (!connected) {
    await ctx.reply('❌ Gmail not connected.\n\nRun <code>/emailauth</code> to set it up.', { parse_mode: 'HTML' });
    return false;
  }
  return true;
}

export async function handleEmailCommand(ctx: Context): Promise<void> {
  if (!await requireGmail(ctx)) return;

  const text = ctx.message?.text ?? '';
  const parts = text.split(/\s+/).slice(1);
  const contactQuery = parts[0];
  const description = parts.slice(1).join(' ');

  if (!contactQuery || !description) {
    await ctx.reply(
      '📧 <b>Draft an email</b>\n\n' +
      'Usage: <code>/email &lt;contact&gt; &lt;what to say&gt;</code>\n\n' +
      'Examples:\n' +
      '<code>/email dentist reschedule my appointment to friday 3pm</code>\n' +
      '<code>/email dr.smith@clinic.com follow up on test results</code>\n\n' +
      '<i>Use /contact add to save contacts first</i>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  let toEmail = contactQuery;
  let contactName: string | undefined;

  if (!contactQuery.includes('@')) {
    const contact = await findContact(contactQuery, userId(ctx));
    if (!contact) {
      await ctx.reply(
        `❌ Contact not found: <b>${escapeHtml(contactQuery)}</b>\n\nAdd them first:\n<code>/contact add ${escapeHtml(contactQuery)} their@email.com</code>`,
        { parse_mode: 'HTML' },
      );
      return;
    }
    toEmail = contact.email;
    contactName = contact.name;
  }

  await ctx.replyWithChatAction('typing');
  const draft = await aiDraftEmail(description, toEmail, contactName, userId(ctx));

  if (!draft) {
    await ctx.reply('❌ AI is not available to draft the email. Make sure AI_PROVIDER and AI_API_KEY are set.', { parse_mode: 'HTML' });
    return;
  }

  const preview =
    `📧 <b>Email Draft</b>\n` +
    `<b>To:</b> ${contactName ? `${escapeHtml(contactName)} &lt;${escapeHtml(toEmail)}&gt;` : escapeHtml(toEmail)}\n` +
    `<b>Subject:</b> ${escapeHtml(draft.subject)}\n\n` +
    `${escapeHtml(draft.body)}\n\n` +
    `<i>Draft ID: ${draft.id.slice(0, 6)}</i>`;

  await ctx.reply(preview, {
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [[
        { text: '✅ Send', callback_data: `email_send_${draft.id}` },
        { text: '❌ Discard', callback_data: `email_discard_${draft.id}` },
      ]],
    },
  });
}

export async function handleEmailCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery?.data ?? '';

  if (data.startsWith('email_send_')) {
    const draftId = data.replace('email_send_', '');
    await ctx.replyWithChatAction('typing');
    const ok = await sendDraft(draftId);
    await ctx.answerCallbackQuery();
    await ctx.reply(ok ? '✅ Email sent!' : '❌ Failed to send. Check Gmail connection with /emailauth.', { parse_mode: 'HTML' });
    return;
  }

  if (data.startsWith('email_discard_')) {
    const draftId = data.replace('email_discard_', '');
    await deleteDraft(draftId);
    await ctx.answerCallbackQuery();
    await ctx.reply('🗑️ Draft discarded.', { parse_mode: 'HTML' });
  }
}

export async function handleDrafts(ctx: Context): Promise<void> {
  if (!await requireGmail(ctx)) return;
  const drafts = await listDrafts(userId(ctx));
  if (drafts.length === 0) {
    await ctx.reply('📭 No unsent drafts.\n\n<code>/email dentist reschedule appointment</code>', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📧 <b>Unsent Drafts (${drafts.length})</b>\n`];
  for (const d of drafts) {
    lines.push(`• <code>${d.id.slice(0, 6)}</code> To: <b>${escapeHtml(d.contactName ?? d.to)}</b>\n  ${escapeHtml(d.subject)}`);
  }
  lines.push('\n<i>Use /email to create a new draft</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleInbox(ctx: Context): Promise<void> {
  if (!await requireGmail(ctx)) return;
  await ctx.replyWithChatAction('typing');
  const messages = await getInboxMessages(5);
  if (messages.length === 0) {
    await ctx.reply('📭 No unread emails (or Gmail not reachable).', { parse_mode: 'HTML' });
    return;
  }
  const lines = [`📬 <b>Inbox (${messages.length} unread)</b>\n`];
  let i = 1;
  for (const m of messages) {
    lines.push(
      `${i}. [<code>${escapeHtml(m.id)}</code>] <b>${escapeHtml(m.subject)}</b>\n` +
      `   From: ${escapeHtml(m.from)}\n` +
      `   <i>${escapeHtml(m.snippet.slice(0, 80))}</i>`,
    );
    i++;
  }
  lines.push('\n<i>Use /emailread &lt;id&gt; to read full email</i>');
  lines.push('<i>Use /emailreply &lt;id&gt; &lt;your reply&gt; to reply</i>');
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

export async function handleEmailRead(ctx: Context): Promise<void> {
  if (!await requireGmail(ctx)) return;
  const text = ctx.message?.text ?? '';
  const parts = text.trim().split(/\s+/);
  const messageId = parts[1];
  if (!messageId) {
    await ctx.reply('Usage: <code>/emailread &lt;messageId&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  await ctx.replyWithChatAction('typing');
  const email = await readEmail(messageId);
  if (!email) {
    await ctx.reply('❌ Could not fetch that email. Check the message ID.', { parse_mode: 'HTML' });
    return;
  }
  const summary = await summarizeEmail(email.body);
  const bodyPreview = email.body.slice(0, 800);
  const reply =
    `📧 <b>${escapeHtml(email.subject)}</b>\n` +
    `<b>From:</b> ${escapeHtml(email.from)}\n` +
    `<b>Date:</b> ${escapeHtml(email.date)}\n\n` +
    `📝 <b>Summary:</b> ${escapeHtml(summary)}\n\n` +
    `<code>${escapeHtml(bodyPreview)}${email.body.length > 800 ? '…' : ''}</code>`;
  await ctx.reply(reply, {
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [[
        { text: '↩️ Reply', callback_data: `email_reply_${messageId}` },
      ]],
    },
  });
}

export async function handleEmailReply(ctx: Context): Promise<void> {
  if (!await requireGmail(ctx)) return;
  const text = ctx.message?.text ?? '';
  const parts = text.trim().split(/\s+/);
  const messageId = parts[1];
  const replyText = parts.slice(2).join(' ');
  if (!messageId || !replyText) {
    await ctx.reply('Usage: <code>/emailreply &lt;messageId&gt; &lt;your reply text&gt;</code>', { parse_mode: 'HTML' });
    return;
  }
  await ctx.replyWithChatAction('typing');
  const ok = await replyToEmail(messageId, replyText);
  if (ok) {
    await ctx.reply('✅ Reply sent!', { parse_mode: 'HTML' });
  } else {
    await ctx.reply('❌ Failed to send reply. Check Gmail connection with /emailauth.', { parse_mode: 'HTML' });
  }
}

export async function handleEmailReplyCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery?.data ?? '';
  const messageId = data.replace('email_reply_', '');
  await ctx.answerCallbackQuery();
  await ctx.reply(
    `↩️ To reply, send:\n<code>/emailreply ${escapeHtml(messageId)} your reply text here</code>`,
    { parse_mode: 'HTML' },
  );
}
