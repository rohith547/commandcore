import { type AIProvider, type AICompletionOptions, type AICompletionResult } from '../types';
import { createLogger } from '../../logger';

const log = createLogger('openai-provider');

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIResponse {
  choices: { message: { content: string } }[];
  model: string;
  usage?: { total_tokens: number };
}

export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gpt-4o-mini') {
    this.apiKey = apiKey;
    this.model = model;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(prompt: string, options?: AICompletionOptions): Promise<AICompletionResult> {
    const messages: OpenAIMessage[] = [];

    if (options?.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        max_tokens: options?.maxTokens ?? 1024,
        temperature: options?.temperature ?? 0.7,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      log.error({ status: response.status }, 'OpenAI API error');
      throw new Error(`OpenAI API error ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = (await response.json()) as OpenAIResponse;
    const text = data.choices[0]?.message?.content ?? '';

    return {
      text,
      model: data.model,
      tokensUsed: data.usage?.total_tokens,
    };
  }
}
