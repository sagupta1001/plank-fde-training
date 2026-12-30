// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { chatModel, chatTools } from './chat';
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
});
