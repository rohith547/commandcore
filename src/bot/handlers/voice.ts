import { type Context } from 'grammy';
import { createWriteStream } from 'fs';
import { unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import { createLogger } from '../../logger';
import { handleNaturalLanguage } from './naturalLanguage';

const log = createLogger('bot:voice');

export async function handleVoice(ctx: Context): Promise<void> {
  const voice = ctx.message?.voice;
  if (!voice) return;

  await ctx.replyWithChatAction('typing');

  // Only works with OpenAI or Anthropic provider (needs Whisper)
  const apiKey = process.env.AI_API_KEY;
  const provider = process.env.AI_PROVIDER;

  if (!apiKey || !['openai', 'anthropic'].includes(provider ?? '')) {
    await ctx.reply(
      '🎙️ Voice commands require OpenAI or Anthropic.\nSet <code>AI_PROVIDER=openai</code> and <code>AI_API_KEY</code> in your .env',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const tmpPath = join(tmpdir(), `voice_${Date.now()}.ogg`);

  try {
    // Download the voice file from Telegram
    const fileInfo = await ctx.api.getFile(voice.file_id);
    const filePath = fileInfo.file_path;
    if (!filePath) throw new Error('No file_path from Telegram');

    const botToken = process.env.TELEGRAM_BOT_TOKEN ?? '';
    const downloadUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;

    const response = await fetch(downloadUrl);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    if (!response.body) throw new Error('No response body');

    const fileStream = createWriteStream(tmpPath);
    await pipeline(response.body as unknown as NodeJS.ReadableStream, fileStream);

    // Transcribe with OpenAI Whisper
    const transcript = await transcribeWithWhisper(tmpPath, apiKey);
    log.info({ transcript, durationSec: voice.duration }, 'Voice transcribed');

    if (!transcript.trim()) {
      await ctx.reply("🎙️ I couldn't understand the audio. Please try again.");
      return;
    }

    await ctx.reply(`🎙️ <i>"${transcript}"</i>`, { parse_mode: 'HTML' });

    // Inject transcript as a text message and route through NL handler
    const syntheticCtx = Object.create(ctx) as Context;
    (syntheticCtx as { message: typeof ctx.message }).message = {
      ...ctx.message!,
      text: transcript,
      voice: undefined,
    };
    await handleNaturalLanguage(syntheticCtx);
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    log.error({ err: error.message }, 'Voice handler failed');
    await ctx.reply(`❌ Voice transcription failed: ${error.message.slice(0, 200)}`);
  } finally {
    unlink(tmpPath).catch(() => {/* ignore cleanup errors */});
  }
}

async function transcribeWithWhisper(filePath: string, apiKey: string): Promise<string> {
  const { createReadStream } = await import('fs');
  const FormData = (await import('form-data')).default;

  const form = new FormData();
  form.append('file', createReadStream(filePath), { filename: 'voice.ogg', contentType: 'audio/ogg' });
  form.append('model', 'whisper-1');

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, ...form.getHeaders() },
    body: form.getBuffer(),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Whisper API error ${response.status}: ${text.slice(0, 200)}`);
  }

  const data = await response.json() as { text?: string };
  return data.text ?? '';
}
