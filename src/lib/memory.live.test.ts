import { expect, it } from 'vitest';
import { chatModel } from './chat';
import { extractMemories } from './memory';

it('extracts a fact about the person with the small model', async () => {
  const memories = await extractMemories(
    chatModel('small'),
    {
      user: 'I work in the Finance team, and I want short answers.',
      assistant: 'Got it. What can I help you with?',
    },
    []
  );
  console.log(memories);
  expect(memories.length).toBeGreaterThan(0);
  expect(memories[0].text.toLowerCase()).toContain('the person');
});

it('tells the kinds of memory apart', async () => {
  const memories = await extractMemories(
    chatModel('small'),
    {
      user: 'I run the support team and prefer short answers. I am handling the refund case for order 4411, which will take a few weeks.',
      assistant: 'Got it. What do you need for the refund?',
    },
    []
  );
  console.log(memories);
  expect(memories.map(({ kind }) => kind).sort()).toEqual([
    'case',
    'entity',
    'preference',
  ]);
});
