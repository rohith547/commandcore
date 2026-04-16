import { z } from 'zod';
import { actionRegistry } from '../registry';
import { getAIProvider } from '../../ai/provider';
import { createLogger } from '../../logger';

const log = createLogger('action:ai-task');

const paramsSchema = z.object({
  prompt: z.string().min(1, 'prompt is required').max(2000, 'prompt too long'),
});

actionRegistry.register({
  name: 'run_ai_task',
  description: 'Run a task using the configured AI provider',
  paramsSchema,
  handler: async (input) => {
    const params = input.params as z.infer<typeof paramsSchema>;
    const provider = getAIProvider();

    if (!provider.isAvailable()) {
      return {
        success: false,
        message: `AI provider "${provider.name}" is not available. Check AI_API_KEY configuration.`,
        summary: '❌ AI provider unavailable',
      };
    }

    log.info({ provider: provider.name, promptLength: params.prompt.length }, 'Running AI task');

    const result = await provider.complete(params.prompt, {
      systemPrompt: 'You are a helpful assistant for a personal automation system called CommandCore.',
    });

    const summary = result.text.slice(0, 200) + (result.text.length > 200 ? '...' : '');

    return {
      success: true,
      message: result.text,
      data: {
        model: result.model ?? provider.name,
        tokensUsed: result.tokensUsed ?? 0,
      },
      summary,
    };
  },
});
