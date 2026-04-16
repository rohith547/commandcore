import { z } from 'zod';

export interface ActionInput<TParams = unknown> {
  triggeredBy: string;
  correlationId?: string;
  params: TParams;
}

export interface ActionResult {
  success: boolean;
  message: string;
  data?: Record<string, unknown>;
  summary?: string;
}

export interface ActionDefinition<TParams = unknown> {
  name: string;
  description: string;
  paramsSchema?: z.ZodSchema<TParams>;
  handler: (input: ActionInput<TParams>) => Promise<ActionResult>;
  timeout?: number;
  maxAttempts?: number;
}
