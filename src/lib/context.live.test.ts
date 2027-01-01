import type { UIMessage } from 'ai';
import { expect, it } from 'vitest';
import { chatModel } from './chat';
import { summarize } from './context';

const message = (role: UIMessage['role'], text: string): UIMessage => ({
  id: text,
  role,
  parts: [{ type: 'text', text }],
});

it('summarizes 3 messages with the small model', async () => {
  const summary = await summarize(chatModel('small'), [
    message(
      'user',
      'We are moving the Lisbon office on 14 March. Our budget is 8,200 euros. What should we book first?'
    ),
    message(
      'assistant',
      'Book the movers first, because good ones fill up weeks ahead. Then arrange the internet connection at the new address.'
    ),
    message('user', 'We chose Rapid Movers. Who tells the landlord?'),
  ]);
  console.log(summary);
  expect(summary).toContain('Lisbon');
  expect(summary).toContain('Rapid Movers');
  // It is asked for under 150, and small models count loosely.
  expect(summary.split(/\s+/).length).toBeLessThan(200);
});

it('does not call a shortened page empty', async () => {
  const summary = await summarize(chatModel('small'), [
    message('user', 'What does this page say about Porto?'),
    {
      id: 'page',
      role: 'assistant',
      parts: [
        {
          type: 'tool-read_url',
          toolCallId: 'page',
          state: 'output-available',
          input: { url: 'https://en.wikipedia.org/wiki/Porto' },
          output: `Porto - Wikipedia\nMain menu\nContents\n${'Navigation link\n'.repeat(100)}Porto is a city.`,
        },
        { type: 'text', text: 'Porto is the second city of Portugal.' },
      ],
    },
  ]);
  console.log(summary);
  expect(summary).toContain('second');
  expect(summary).not.toMatch(
    /empty|no article|only navigation|cut off|incomplete|unverified|not confirmed/i
  );
});
