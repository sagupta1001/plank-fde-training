import { expect, it } from 'vitest';
import { anthropic, openai, type Usage } from './providers';
import { createTools, type ToolCall } from './tools';

it('streams a real reply from Claude, with its usage', async () => {
  let reply = '';
  const used: Usage[] = [];
  await anthropic().stream(
    {
      model: 'claude-haiku-5-5',
      system: 'Answer in one word.',
      messages: [
        { role: 'user', content: 'What color is a clear daytime sky?' },
      ],
      maxTokens: 1_000,
    },
    {
      text: (delta) => {
        reply += delta;
      },
      tool: () => {},
      usage: (usage) => used.push(usage),
    }
  );

  expect(reply.toLowerCase()).toContain('blue');
  expect(used).toHaveLength(1);
  expect(used[0].inputTokens).toBeGreaterThan(0);
  expect(used[0].outputTokens).toBeGreaterThan(0);
});

const smallModels = [
  { provider: anthropic(), model: 'claude-haiku-5-5' },
  { provider: openai(), model: 'gpt-6-luna' },
];

it.each(smallModels)(
  '$model multiplies with the calculator',
  async ({ provider, model }) => {
    let reply = '';
    const calls: ToolCall[] = [];
    await provider.stream(
      {
        model,
        messages: [{ role: 'user', content: 'What is 1234 * 5678?' }],
        maxTokens: 2_000,
        tools: createTools(),
      },
      {
        text: (delta) => {
          reply += delta;
        },
        tool: (call) => {
          console.log(model, call);
          calls.push(call);
        },
        usage: () => {},
      }
    );

    expect(calls).toContainEqual({
      name: 'calculator',
      input: { expression: expect.any(String) },
      result: '7006652',
      failed: false,
    });
    expect(reply.replace(/\D/g, '')).toContain('7006652');
  }
);

it.each(smallModels)(
  '$model remembers the tool calls of earlier turns',
  async ({ provider, model }) => {
    let reply = '';
    await provider.stream(
      {
        model,
        messages: [
          { role: 'user', content: 'Work out 17 * 3, then 1 / 0.' },
          { role: 'assistant', content: 'Let me work those out.' },
          {
            role: 'tool',
            call: {
              name: 'calculator',
              input: { expression: '17 * 3' },
              result: '51',
              failed: false,
            },
          },
          {
            role: 'tool',
            // What a call whose arguments were not JSON leaves behind.
            call: {
              name: 'calculator',
              input: '{"expression":',
              result: 'Invalid input, code QX-88',
              failed: true,
            },
          },
          {
            role: 'user',
            content: 'Which code did the failed calculator call report?',
          },
        ],
        maxTokens: 2_000,
        tools: createTools(),
      },
      {
        text: (delta) => {
          reply += delta;
        },
        tool: () => {},
        usage: () => {},
      }
    );
    expect(reply).toContain('QX-88');
  }
);
