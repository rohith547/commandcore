import { google } from 'googleapis';
import { getAuthenticatedClient } from './auth';
import { getAIProvider } from '../ai/provider';
import { prisma } from '../db/client';
import { createLogger } from '../logger';

export interface InboxMessage {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

const log = createLogger('gmail-service');

export interface EmailDraftRecord {
  id: string;
  to: string;
  subject: string;
  body: string;
  contactName: string | null;
  sent: boolean;
  sentAt: Date | null;
  userId: string;
  createdAt: Date;
}

function encodeEmail(to: string, subject: string, body: string, from?: string): string {
  const lines = [
    from ? `From: ${from}` : '',
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    'MIME-Version: 1.0',
    '',
    body,
  ].filter((l, i) => i !== 0 || l !== '');
  return Buffer.from(lines.join('\r\n')).toString('base64url');
}

export async function sendEmail(to: string, subject: string, body: string): Promise<boolean> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    log.error('Gmail not authenticated');
    return false;
  }
  try {
    const gmail = google.gmail({ version: 'v1', auth });
    const raw = encodeEmail(to, subject, body);
    await gmail.users.messages.send({ userId: 'me', requestBody: { raw } });
    log.info({ to, subject }, 'Email sent');
    return true;
  } catch (err) {
    log.error({ err, to }, 'Failed to send email');
    return false;
  }
}

export async function getInboxSummary(maxResults = 5): Promise<Array<{ from: string; subject: string; snippet: string; date: string }>> {
  const auth = await getAuthenticatedClient();
  if (!auth) return [];
  try {
    const gmail = google.gmail({ version: 'v1', auth });
    const list = await gmail.users.messages.list({
      userId: 'me',
      maxResults,
      labelIds: ['INBOX', 'UNREAD'],
    });
    const messages = list.data.messages ?? [];
    const results = [];
    for (const msg of messages) {
      const full = await gmail.users.messages.get({ userId: 'me', id: msg.id! });
      const headers = full.data.payload?.headers ?? [];
      const from = headers.find((h) => h.name === 'From')?.value ?? 'Unknown';
      const subject = headers.find((h) => h.name === 'Subject')?.value ?? '(no subject)';
      const date = headers.find((h) => h.name === 'Date')?.value ?? '';
      const snippet = full.data.snippet ?? '';
      results.push({ from, subject, snippet, date });
    }
    return results;
  } catch (err) {
    log.error({ err }, 'Failed to fetch inbox');
    return [];
  }
}

export async function getInboxMessages(maxResults = 10): Promise<InboxMessage[]> {
  const auth = await getAuthenticatedClient();
  if (!auth) return [];
  try {
    const gmail = google.gmail({ version: 'v1', auth });
    const list = await gmail.users.messages.list({
      userId: 'me',
      maxResults,
      labelIds: ['INBOX', 'UNREAD'],
    });
    const messages = list.data.messages ?? [];
    const results: InboxMessage[] = [];
    for (const msg of messages) {
      const full = await gmail.users.messages.get({ userId: 'me', id: msg.id! });
      const headers = full.data.payload?.headers ?? [];
      const from = headers.find((h) => h.name === 'From')?.value ?? 'Unknown';
      const subject = headers.find((h) => h.name === 'Subject')?.value ?? '(no subject)';
      const date = headers.find((h) => h.name === 'Date')?.value ?? '';
      const snippet = full.data.snippet ?? '';
      results.push({ id: msg.id!, from, subject, snippet, date });
    }
    return results;
  } catch (err) {
    log.error({ err }, 'Failed to fetch inbox messages');
    return [];
  }
}

function extractEmailBody(payload: any): string {
  if (!payload) return '';

  // Single-part plain text
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
  }

  // Multipart: prefer text/plain part
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return Buffer.from(part.body.data, 'base64url').toString('utf-8');
      }
    }
    // Recurse into nested multipart
    for (const part of payload.parts) {
      const nested = extractEmailBody(part);
      if (nested) return nested;
    }
  }

  return '';
}

export async function readEmail(messageId: string): Promise<{ from: string; subject: string; body: string; date: string } | null> {
  const auth = await getAuthenticatedClient();
  if (!auth) return null;
  try {
    const gmail = google.gmail({ version: 'v1', auth });
    const full = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const headers = full.data.payload?.headers ?? [];
    const from = headers.find((h) => h.name === 'From')?.value ?? 'Unknown';
    const subject = headers.find((h) => h.name === 'Subject')?.value ?? '(no subject)';
    const date = headers.find((h) => h.name === 'Date')?.value ?? '';
    const body = extractEmailBody(full.data.payload) || full.data.snippet || '';
    return { from, subject, body, date };
  } catch (err) {
    log.error({ err, messageId }, 'Failed to read email');
    return null;
  }
}

export async function summarizeEmail(body: string): Promise<string> {
  try {
    const ai = getAIProvider();
    if (!ai.isAvailable()) return body.slice(0, 300);
    const result = await ai.complete(
      `Summarize this email in 2-3 sentences, focus on action items and key info:\n\n${body}`,
      { maxTokens: 200 },
    );
    return result.text.trim();
  } catch {
    return body.slice(0, 300);
  }
}

function encodeReply(
  to: string,
  subject: string,
  body: string,
  inReplyTo: string,
  references: string,
): string {
  const lines = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `In-Reply-To: ${inReplyTo}`,
    `References: ${references}`,
    'Content-Type: text/plain; charset=utf-8',
    'MIME-Version: 1.0',
    '',
    body,
  ];
  return Buffer.from(lines.join('\r\n')).toString('base64url');
}

export async function replyToEmail(messageId: string, replyBody: string): Promise<boolean> {
  const auth = await getAuthenticatedClient();
  if (!auth) return false;
  try {
    const gmail = google.gmail({ version: 'v1', auth });
    const full = await gmail.users.messages.get({ userId: 'me', id: messageId });
    const headers = full.data.payload?.headers ?? [];
    const from = headers.find((h) => h.name === 'From')?.value ?? '';
    const subject = headers.find((h) => h.name === 'Subject')?.value ?? '';
    const msgId = headers.find((h) => h.name === 'Message-ID')?.value ?? '';
    const existingRefs = headers.find((h) => h.name === 'References')?.value ?? '';
    const replySubject = subject.startsWith('Re:') ? subject : `Re: ${subject}`;
    const references = existingRefs ? `${existingRefs} ${msgId}` : msgId;
    const raw = encodeReply(from, replySubject, replyBody, msgId, references);
    await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw, threadId: full.data.threadId ?? undefined },
    });
    log.info({ messageId }, 'Reply sent');
    return true;
  } catch (err) {
    log.error({ err, messageId }, 'Failed to reply to email');
    return false;
  }
}

export async function aiDraftEmail(
  description: string,
  toEmail: string,
  contactName: string | undefined,
  userId: string,
): Promise<EmailDraftRecord | null> {
  const ai = getAIProvider();
  if (!ai.isAvailable()) return null;

  const prompt = `Draft a brief, professional email based on this request: "${description}"
Contact name: ${contactName ?? 'not specified'}
To email: ${toEmail}

Return ONLY a JSON object with this exact format (no markdown, no extra text):
{"subject": "...", "body": "..."}

Keep the body under 150 words, friendly but professional.`;

  try {
    const result = await ai.complete(prompt, { maxTokens: 300 });
    const parsed = JSON.parse(result.text.trim()) as { subject: string; body: string };

    const draft = await prisma.emailDraft.create({
      data: {
        to: toEmail,
        subject: parsed.subject,
        body: parsed.body,
        contactName: contactName ?? null,
        userId,
      },
    });
    return draft as EmailDraftRecord;
  } catch (err) {
    log.error({ err }, 'AI draft failed');
    return null;
  }
}

export async function listDrafts(userId: string): Promise<EmailDraftRecord[]> {
  return prisma.emailDraft.findMany({
    where: { userId, sent: false },
    orderBy: { createdAt: 'desc' },
    take: 10,
  }) as Promise<EmailDraftRecord[]>;
}

export async function sendDraft(draftId: string): Promise<boolean> {
  const draft = await prisma.emailDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.sent) return false;
  const ok = await sendEmail(draft.to, draft.subject, draft.body);
  if (ok) {
    await prisma.emailDraft.update({
      where: { id: draftId },
      data: { sent: true, sentAt: new Date() },
    });
  }
  return ok;
}

export async function deleteDraft(draftId: string): Promise<void> {
  await prisma.emailDraft.delete({ where: { id: draftId } }).catch(() => {});
}
