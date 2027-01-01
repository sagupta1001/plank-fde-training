// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { chatModel, chatTools } from './chat';
import { env } from './env';
import { anthropic, openai } from './providers';
import { createTools, tool } from './tools';

describe('chatModel', () => {
  it.each([anthropic(), openai()])(
    'uses the default model of $name',
    ({ name, models }) => {
      const model = chatModel({ provider: name, model: '' });
      expect(model.modelId).toBe(models[0].id);
      expect(model.provider).toContain(name);
    }
  );

  it('lets a model id replace the default', () => {
    expect(chatModel({ model: 'claude-haiku-5-5' }).modelId).toBe(
      'claude-haiku-5-5'
    );
  });

  it.each([anthropic(), openai()])(
    'uses the small model of $name, whatever CHAT_MODEL says',
    ({ name, small }) => {
      const { CHAT_PROVIDER, CHAT_MODEL } = env;
      Object.assign(env, { CHAT_PROVIDER: name, CHAT_MODEL: 'other' });
      try {
        expect(chatModel('small').modelId).toBe(small.id);
      } finally {
        Object.assign(env, { CHAT_PROVIDER, CHAT_MODEL });
      }
    }
  );

  it('refuses an unknown provider', () => {
    expect(() => chatModel({ provider: 'other' })).toThrow(
      'CHAT_PROVIDER must be anthropic or openai, not other'
    );
  });
});

describe('chatTools', () => {
  const options = { toolCallId: '1', messages: [], context: {} };

  it('keeps the name, description and schema of every tool', () => {
    const registry = createTools({ tavilyKey: 'key' });
    const tools = chatTools(registry);
    expect(Object.keys(tools)).toEqual(registry.map(({ name }) => name));
    for (const { name, description, input } of registry) {
      expect(tools[name].description).toBe(description);
      expect(tools[name].inputSchema).toBe(input);
    }
  });

  it('runs the tool from the registry', async () => {
    const { calculator } = chatTools(createTools());
    expect(await calculator.execute?.({ expression: '6 * 7' }, options)).toBe(
      '42'
    );
  });

  it('throws the reason when a tool fails', async () => {
    const broken = tool({
      name: 'broken',
      description: '',
      input: z.object({}),
      run: async () => {
        throw new Error('fetch failed', { cause: new Error('no network') });
      },
    });
    await expect(
      chatTools([broken]).broken.execute?.({}, options)
    ).rejects.toThrow('fetch failed: no network');
  });

  it('logs the details of an internal failure, and does not show them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = tool({
      name: 'broken',
      description: '',
      input: z.object({}),
      internal: true,
      run: async () => {
        throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
      },
    });
    await expect(
      chatTools([broken]).broken.execute?.({}, options)
    ).rejects.toThrow(/^broken failed because of a problem on the server$/);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('10.0.0.5'));
    log.mockRestore();
  });

  it('does not start a tool after Stop', async () => {
    const run = vi.fn(async () => '');
    const tools = chatTools([
      tool({ name: 'any', description: '', input: z.object({}), run }),
    ]);
    await expect(
      tools.any.execute?.({}, { ...options, abortSignal: AbortSignal.abort() })
    ).rejects.toThrow();
    expect(run).not.toHaveBeenCalled();
  });
});
