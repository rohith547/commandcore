import { type ActionDefinition, type ActionInput, type ActionResult } from './types';
import { createLogger } from '../logger';

const log = createLogger('action-registry');

export class ActionRegistry {
  private readonly actions = new Map<string, ActionDefinition>();

  register<TParams>(action: ActionDefinition<TParams>): void {
    if (this.actions.has(action.name)) {
      log.warn({ action: action.name }, 'Overwriting existing action registration');
    }
    this.actions.set(action.name, action as ActionDefinition<unknown>);
    log.debug({ action: action.name }, 'Action registered');
  }

  get(name: string): ActionDefinition | undefined {
    return this.actions.get(name);
  }

  getAll(): ActionDefinition[] {
    return Array.from(this.actions.values());
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  async execute(name: string, input: ActionInput<unknown>): Promise<ActionResult> {
    const action = this.actions.get(name);
    if (!action) {
      throw new Error(`Unknown action: ${name}`);
    }

    // Validate params if schema provided
    if (action.paramsSchema) {
      const result = action.paramsSchema.safeParse(input.params);
      if (!result.success) {
        const errors = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
        throw new Error(`Invalid params for action "${name}": ${errors}`);
      }
      input = { ...input, params: result.data };
    }

    log.info({ action: name, triggeredBy: input.triggeredBy, correlationId: input.correlationId }, 'Executing action');

    const result = await action.handler(input);

    log.info({ action: name, success: result.success }, 'Action completed');
    return result;
  }
}

export const actionRegistry = new ActionRegistry();
