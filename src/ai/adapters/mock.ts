import { type AIProvider, type AICompletionOptions, type AICompletionResult } from '../types';

export class MockAIProvider implements AIProvider {
  readonly name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async complete(prompt: string, _options?: AICompletionOptions): Promise<AICompletionResult> {
    // Simulate a small delay
    await new Promise((resolve) => setTimeout(resolve, 50));

    const truncated = prompt.length > 100 ? prompt.slice(0, 100) + '...' : prompt;

    return {
      text: `[Mock AI Response]\n\nI received your prompt: "${truncated}"\n\nIn production, this would be processed by a real AI provider (OpenAI, Anthropic, etc.). Configure AI_PROVIDER and AI_API_KEY in your .env to enable real AI.`,
      model: 'mock-v1',
      tokensUsed: 0,
    };
  }
}
