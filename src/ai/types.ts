export interface AIProvider {
  readonly name: string;
  complete(prompt: string, options?: AICompletionOptions): Promise<AICompletionResult>;
  isAvailable(): boolean;
}

export interface AICompletionOptions {
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
}

export interface AICompletionResult {
  text: string;
  model?: string;
  tokensUsed?: number;
}
