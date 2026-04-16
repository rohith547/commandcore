import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnthropicProvider } from '../../src/ai/adapters/anthropic';

vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{ type: 'text', text: 'Hello from Claude!' }],
          model: 'claude-3-haiku-20240307',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      },
    })),
  };
});

describe('AnthropicProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('isAvailable returns true when apiKey is set', () => {
    const provider = new AnthropicProvider('sk-test-key');
    expect(provider.isAvailable()).toBe(true);
  });

  it('isAvailable returns false when apiKey is empty', () => {
    const provider = new AnthropicProvider('');
    expect(provider.isAvailable()).toBe(false);
  });

  it('has name "anthropic"', () => {
    const provider = new AnthropicProvider('sk-test-key');
    expect(provider.name).toBe('anthropic');
  });

  it('complete returns text from Anthropic response', async () => {
    const provider = new AnthropicProvider('sk-test-key');
    const result = await provider.complete('Say hello');
    expect(result.text).toBe('Hello from Claude!');
    expect(result.model).toBe('claude-3-haiku-20240307');
    expect(result.tokensUsed).toBe(15);
  });

  it('complete passes system prompt when provided', async () => {
    // Get the mocked constructor and check what was called on its instance
    const Anthropic = (await import('@anthropic-ai/sdk')).default as ReturnType<typeof vi.fn>;
    const mockCreate = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'Hi' }],
      model: 'claude-3-haiku-20240307',
      usage: { input_tokens: 5, output_tokens: 3 },
    });
    Anthropic.mockImplementationOnce(() => ({ messages: { create: mockCreate } }));

    const { AnthropicProvider: FreshProvider } = await import('../../src/ai/adapters/anthropic');
    const provider = new FreshProvider('sk-test-key');
    await provider.complete('Hello', { systemPrompt: 'You are a test bot', maxTokens: 100 });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ system: 'You are a test bot', max_tokens: 100 }),
    );
  });
});
