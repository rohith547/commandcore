import { type Context, InlineKeyboard } from 'grammy';
import { getAIProvider } from '../../../ai/provider';
import { sendEmail } from '../../../email/service';
import { isGmailConnected } from '../../../email/auth';
import { prisma } from '../../../db/client';
import { createLogger } from '../../../logger';

const log = createLogger('email-handler');

// Pending email drafts awaiting confirmation: key -> payload
const pendingEmails = new Map<string, { to: string; subject: string; body: string; taskId?: string }>();

// Known dentist contacts near 75068
const DENTISTS_75068 = [
  { name: 'Little Elm Dentistry', email: 'littleelmdentistry@smilegeneration.com', phone: '(972) 332-4127', rating: '4.5★' },
  { name: 'Lakefront Family Dentistry', email: 'nicolebellinghamdds@lakefrontfamilydentist.com', phone: '(972) 292-3820', rating: '⭐ Highly rated' },
];

async function composeAppointmentEmail(
  taskTitle: string,
  recipientName: string,
  senderName: string
): Promise<{ subject: string; body: string }> {
  const ai = getAIProvider();

  if (!ai.isAvailable()) {
    return {
      subject: `New Patient Appointment Request`,
      body: `Dear ${recipientName} team,\n\nI would like to schedule a dental appointment at your earliest convenience.\n\nMy name is ${senderName} and I am a new patient. Please let me know your available dates and times.\n\nBest regards,\n${senderName}`,
    };
  }

  const result = await ai.complete(
    `Write a professional, friendly email to schedule a dental appointment. Keep it short (4-6 sentences max).
Task: "${taskTitle}"
Sender name: ${senderName}
Dental office: ${recipientName}
The person is a NEW patient in Little Elm TX 75068.

Return ONLY the email with this exact format:
SUBJECT: <subject line>
BODY:
<email body>`,
    { maxTokens: 300, temperature: 0.4 }
  );

  const text = result.text.trim();
  const subjectMatch = text.match(/SUBJECT:\s*(.+)/i);
  const bodyMatch = text.match(/BODY:\s*([\s\S]+)/i);

  return {
    subject: subjectMatch?.[1]?.trim() ?? 'New Patient Appointment Request',
    body: bodyMatch?.[1]?.trim() ?? text,
  };
}

export async function handleEmailTask(ctx: Context): Promise<void> {
  const userId = String(ctx.from?.id ?? 'unknown');

  if (!await isGmailConnected()) {
    await ctx.reply(
      '⚠️ <b>Email not configured</b>\n\nAdd to Pi .env:\n' +
      '<code>EMAIL_FROM=yourgmail@gmail.com\n' +
      'EMAIL_APP_PASSWORD=your_app_password</code>\n\n' +
      '<a href="https://myaccount.google.com/apppasswords">Get Gmail App Password →</a>',
      { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }
    );
    return;
  }

  // Show dentist options with inline buttons
  const keyboard = new InlineKeyboard();
  DENTISTS_75068.forEach((d, i) => {
    keyboard.text(`${d.rating} ${d.name}`, `dentist_pick_${i}`).row();
  });

  await ctx.reply(
    `🦷 <b>Schedule Dental Appointment</b>\n\nWhich dentist should I email?\n\n` +
    DENTISTS_75068.map(d => `<b>${d.name}</b>\n📞 ${d.phone}\n📧 ${d.email}`).join('\n\n'),
    { parse_mode: 'HTML', reply_markup: keyboard }
  );
}

export async function handleDentistPickCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery?.data ?? '';
  await ctx.answerCallbackQuery();

  if (!data.startsWith('dentist_pick_')) return;
  const index = parseInt(data.replace('dentist_pick_', ''), 10);
  const dentist = DENTISTS_75068[index];
  if (!dentist) return;

  await ctx.editMessageText(`✍️ Writing email to <b>${dentist.name}</b>...`, { parse_mode: 'HTML' });

  const senderName = ctx.from?.first_name ?? 'Rohith';
  const draft = await composeAppointmentEmail('Schedule dental appointment', dentist.name, senderName);

  const confirmKey = `email_confirm_${Date.now()}`;
  const cancelKey = `email_cancel_${confirmKey}`;
  pendingEmails.set(confirmKey, { to: dentist.email, subject: draft.subject, body: draft.body });

  const keyboard = new InlineKeyboard()
    .text('✅ Send this email', confirmKey)
    .text('❌ Cancel', cancelKey);

  await ctx.reply(
    `📧 <b>Draft Email</b>\n\n` +
    `<b>To:</b> ${dentist.email}\n` +
    `<b>Subject:</b> ${draft.subject}\n\n` +
    `<b>Body:</b>\n<i>${draft.body}</i>`,
    { parse_mode: 'HTML', reply_markup: keyboard }
  );
}

export async function handleEmailConfirmCallback(ctx: Context): Promise<void> {
  const data = ctx.callbackQuery?.data ?? '';
  await ctx.answerCallbackQuery();

  if (data.startsWith('email_cancel_')) {
    const key = data.replace('email_cancel_', '');
    pendingEmails.delete(key);
    await ctx.editMessageText('❌ Email cancelled.');
    return;
  }

  if (data.startsWith('email_confirm_')) {
    const pending = pendingEmails.get(data);
    if (!pending) {
      await ctx.editMessageText('⚠️ Session expired. Try /emaildentist again.');
      return;
    }
    pendingEmails.delete(data);

    try {
      await ctx.editMessageText('📤 Sending email...');
      const ok = await sendEmail(pending.to, pending.subject, pending.body);
      if (!ok) throw new Error('Gmail send failed — check /emailauth');

      await ctx.reply(
        `✅ <b>Email sent!</b>\n\n📧 To: ${pending.to}\n📋 Subject: ${pending.subject}\n\n` +
        `<i>They usually reply within 24 hours. I'll remind you if you don't hear back.</i>`,
        { parse_mode: 'HTML' }
      );

      // Update dental task if exists
      if (pending.taskId) {
        await prisma.task.update({
          where: { id: pending.taskId },
          data: { status: 'done', completedAt: new Date() },
        });
      }

      log.info({ to: pending.to }, 'Appointment email sent');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await ctx.reply(`❌ Failed to send: ${msg}\n\nCheck EMAIL_APP_PASSWORD in .env`, { parse_mode: 'HTML' });
    }
  }
}
