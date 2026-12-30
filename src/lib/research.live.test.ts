import { expect, it } from 'vitest';
import { anthropic } from './providers';
import { research } from './research';

it('answers from the refunds policy, and cites it', async () => {
  const provider = anthropic();
  const answer = await research(
    'How much can a support agent refund without approval?',
    // The small model in both roles keeps this cheap.
    { ...provider, large: provider.small },
    { step: (message) => console.log(message), text: () => {}, spend: () => {} }
  );
  console.log(answer);

  const [text, sources] = answer.split('\n\nSources:\n');
  expect(text).toContain('$200');
  const number = /^\[(\d+)\] .*\/policies\/customer-refunds$/m.exec(sources);
  expect(text).toContain(`[${number?.[1]}]`);
});
