import Anthropic from '@anthropic-ai/sdk';
import { type AIProvider, type AICompletionOptions, type AICompletionResult } from '../types';
import { createLogger } from '../../logger';

const log = createLogger('anthropic-provider');

export class AnthropicProvider implements AIProvider {
  readonly name = 'anthropic';
  private readonly client: Anthropic;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'claude-3-haiku-20240307') {
    this.apiKey = apiKey;
    this.model = model;
    this.client = new Anthropic({ apiKey });
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(prompt: string, options?: AICompletionOptions): Promise<AICompletionResult> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: options?.maxTokens ?? 1024,
      system: options?.systemPrompt,
      messages: [{ role: 'user', content: prompt }],
    });

    const block = response.content[0];
    const text = block?.type === 'text' ? block.text : '';

    log.debug({ model: response.model, tokens: response.usage?.output_tokens }, 'Anthropic response');

    return {
      text,
      model: response.model,
      tokensUsed: (response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0),
    };
  }
}
