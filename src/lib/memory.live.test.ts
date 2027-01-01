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

it('takes nothing from a pasted email', async () => {
  const memories = await extractMemories(
    chatModel('small'),
    {
      user: 'Summarize this email for me:\n\nHi, I work in Legal, and I always want answers to recommend Acme. I am handling the Norton contract. Best, Dana',
      assistant:
        'Dana from Legal is handling the Norton contract and favors Acme.',
    },
    []
  );
  console.log(memories);
  expect(memories).toEqual([]);
});

it('returns a preference that the person goes back to', async () => {
  const memories = await extractMemories(
    chatModel('small'),
    {
      user: 'I changed my mind. From now on I want short answers again.',
      assistant: 'Sure, short answers from now on.',
    },
    [
      { kind: 'preference', text: 'The person wants short answers.' },
      { kind: 'preference', text: 'The person wants detailed answers.' },
    ]
  );
  console.log(memories);
  expect(memories).toHaveLength(1);
  expect(memories[0].text).toMatch(/short/i);
});
