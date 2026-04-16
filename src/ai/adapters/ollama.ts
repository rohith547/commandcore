import { type AIProvider, type AICompletionOptions, type AICompletionResult } from '../types';
import { createLogger } from '../../logger';

const log = createLogger('ollama-provider');

interface OllamaResponse {
  message: { content: string };
  model: string;
  eval_count?: number;
}

export class OllamaProvider implements AIProvider {
  readonly name = 'ollama';
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(baseUrl = 'http://localhost:11434', model = 'llama3.2') {
    this.baseUrl = baseUrl;
    this.model = model;
  }

  isAvailable(): boolean {
    return true; // always try; fails gracefully if Ollama not running
  }

  async complete(prompt: string, options?: AICompletionOptions): Promise<AICompletionResult> {
    const messages: Array<{ role: string; content: string }> = [];

    if (options?.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: false,
        options: {
          num_predict: options?.maxTokens ?? 1024,
          temperature: options?.temperature ?? 0.7,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      log.error({ status: response.status }, 'Ollama API error');
      throw new Error(`Ollama error ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = (await response.json()) as OllamaResponse;
    const text = data.message?.content ?? '';

    return {
      text,
      model: data.model,
      tokensUsed: data.eval_count,
    };
  }
}
