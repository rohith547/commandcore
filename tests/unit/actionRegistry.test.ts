import { describe, it, expect, beforeEach } from 'vitest';
import { ActionRegistry } from '../../src/actions/registry';
import { z } from 'zod';

describe('ActionRegistry', () => {
  let registry: ActionRegistry;

  beforeEach(() => {
    registry = new ActionRegistry();
  });

  it('registers and retrieves an action', () => {
    registry.register({
      name: 'test_action',
      description: 'A test action',
      handler: async () => ({ success: true, message: 'ok' }),
    });
    expect(registry.get('test_action')).toBeDefined();
    expect(registry.get('test_action')!.name).toBe('test_action');
  });

  it('returns undefined for unknown action', () => {
    expect(registry.get('nonexistent')).toBeUndefined();
  });

  it('getAll returns all registered actions', () => {
    registry.register({ name: 'a1', description: 'd1', handler: async () => ({ success: true, message: 'ok' }) });
    registry.register({ name: 'a2', description: 'd2', handler: async () => ({ success: true, message: 'ok' }) });
    expect(registry.getAll()).toHaveLength(2);
  });

  it('executes a registered action', async () => {
    registry.register({
      name: 'greet',
      description: 'Greeter',
      handler: async (input) => ({
        success: true,
        message: `Hello from ${input.triggeredBy}`,
      }),
    });

    const result = await registry.execute('greet', {
      triggeredBy: 'user123',
      params: {},
    });

    expect(result.success).toBe(true);
    expect(result.message).toBe('Hello from user123');
  });

  it('throws when executing unknown action', async () => {
    await expect(
      registry.execute('missing_action', { triggeredBy: 'test', params: {} })
    ).rejects.toThrow('Unknown action: missing_action');
  });

  it('validates params against schema', async () => {
    const schema = z.object({ name: z.string().min(1) });

    registry.register({
      name: 'validated_action',
      description: 'Has schema',
      paramsSchema: schema,
      handler: async (input) => ({
        success: true,
        message: `Name: ${(input.params as { name: string }).name}`,
      }),
    });

    // Valid params
    const result = await registry.execute('validated_action', {
      triggeredBy: 'test',
      params: { name: 'Alice' },
    });
    expect(result.success).toBe(true);

    // Invalid params
    await expect(
      registry.execute('validated_action', { triggeredBy: 'test', params: { name: '' } })
    ).rejects.toThrow('Invalid params');
  });

  it('reports has() correctly', () => {
    registry.register({ name: 'exists', description: '', handler: async () => ({ success: true, message: '' }) });
    expect(registry.has('exists')).toBe(true);
    expect(registry.has('missing')).toBe(false);
  });
});
