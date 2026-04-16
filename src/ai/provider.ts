import { type AppConfig } from '../config/schema';
import { type AIProvider } from './types';
import { MockAIProvider } from './adapters/mock';
import { OpenAIProvider } from './adapters/openai';
import { AnthropicProvider } from './adapters/anthropic';
import { OllamaProvider } from './adapters/ollama';

let _provider: AIProvider | null = null;

export function getAIProvider(config?: AppConfig): AIProvider {
  if (_provider) return _provider;

  const provider = config?.AI_PROVIDER ?? process.env.AI_PROVIDER ?? 'mock';
  const apiKey = config?.AI_API_KEY ?? process.env.AI_API_KEY ?? '';

  switch (provider) {
    case 'ollama':
      _provider = new OllamaProvider(
        config?.OLLAMA_BASE_URL ?? process.env.OLLAMA_BASE_URL,
        config?.OLLAMA_MODEL ?? process.env.OLLAMA_MODEL,
      );
      break;
    case 'openai':
      _provider = new OpenAIProvider(apiKey);
      break;
    case 'anthropic':
      _provider = new AnthropicProvider(apiKey);
      break;
    case 'mock':
    default:
      _provider = new MockAIProvider();
  }

  return _provider;
}

export function resetAIProvider(): void {
  _provider = null;
}
