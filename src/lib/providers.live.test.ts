import { expect, it } from 'vitest';
import { anthropic } from './providers';

it('streams a real reply from Claude, with its usage', async () => {
  let reply = '';
  const usage = await anthropic().stream(
    {
      model: 'claude-haiku-5-5',
      system: 'Answer in one word.',
      messages: [
        { role: 'user', content: 'What color is a clear daytime sky?' },
      ],
      maxTokens: 1_000,
    },
    (text) => {
      reply += text;
    }
  );

  expect(reply.toLowerCase()).toContain('blue');
  expect(usage.inputTokens).toBeGreaterThan(0);
  expect(usage.outputTokens).toBeGreaterThan(0);
});
