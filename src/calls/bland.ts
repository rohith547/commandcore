import { createLogger } from '../logger';

const log = createLogger('bland');
const BLAND_API = 'https://api.bland.ai/v1';

export interface CallRequest {
  phoneNumber: string;
  task: string;          // what the AI should accomplish on the call
  firstSentence?: string; // what it says when they pick up
  voiceId?: string;
}

export interface CallResult {
  callId: string;
  status: string;
}

export interface CallTranscript {
  callId: string;
  status: string;          // completed | failed | in-progress
  summary?: string;
  transcript?: string;
  durationSeconds?: number;
  outcome?: string;
}

function getApiKey(): string {
  const key = process.env.BLAND_API_KEY ?? '';
  if (!key) throw new Error('BLAND_API_KEY not set in .env');
  return key;
}

export async function makeCall(req: CallRequest): Promise<CallResult> {
  const apiKey = getApiKey();

  const body = {
    phone_number: req.phoneNumber,
    task: req.task,
    first_sentence: req.firstSentence ?? `Hi, I'm calling to schedule an appointment.`,
    wait_for_greeting: true,
    record: true,
    answered_by_enabled: true,
    max_duration: 12, // minutes
    model: 'enhanced',
  };

  log.info({ phone: req.phoneNumber.slice(-4) }, 'Initiating Bland.ai call');

  const res = await fetch(`${BLAND_API}/calls`, {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    log.error({ status: res.status, err }, 'Bland.ai call failed');
    throw new Error(`Bland.ai error ${res.status}: ${err.slice(0, 200)}`);
  }

  const data = (await res.json()) as { call_id?: string; status?: string; message?: string };
  if (!data.call_id) throw new Error(data.message ?? 'No call_id returned');

  log.info({ callId: data.call_id }, 'Call initiated');
  return { callId: data.call_id, status: data.status ?? 'queued' };
}

export async function getCallStatus(callId: string): Promise<CallTranscript> {
  const apiKey = getApiKey();

  const res = await fetch(`${BLAND_API}/calls/${callId}`, {
    headers: { authorization: apiKey },
  });

  if (!res.ok) throw new Error(`Bland.ai status error ${res.status}`);

  const data = (await res.json()) as {
    call_id?: string;
    status?: string;
    summary?: string;
    transcripts?: Array<{ text: string; user: string }>;
    call_length?: number;
  };

  const transcript = data.transcripts
    ?.slice(-10) // last 10 exchanges
    .map(t => `${t.user === 'user' ? '📞' : '🤖'} ${t.text}`)
    .join('\n');

  return {
    callId: callId,
    status: data.status ?? 'unknown',
    summary: data.summary,
    transcript,
    durationSeconds: data.call_length ? Math.round(data.call_length * 60) : undefined,
  };
}

export function isBlandAvailable(): boolean {
  return Boolean(process.env.BLAND_API_KEY);
}
