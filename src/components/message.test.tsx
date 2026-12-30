import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Message } from './message';

describe('Message', () => {
  it('shows what the user typed as it is', () => {
    render(
      <Message
        message={{
          id: '1',
          role: 'user',
          parts: [{ type: 'text', text: '**not bold**' }],
        }}
      />
    );
    expect(screen.getByText('**not bold**')).toBeInTheDocument();
  });

  it('shows the text of a reply as Markdown, and its tool calls', () => {
    render(
      <Message
        message={{
          id: '2',
          role: 'assistant',
          parts: [
            { type: 'step-start' },
            {
              type: 'tool-calculator',
              toolCallId: '1',
              state: 'output-available',
              input: { expression: '6 * 7' },
              output: '42',
            },
            { type: 'text', text: 'It is **42**.' },
          ],
        }}
      />
    );
    expect(screen.getByText('calculator')).toBeInTheDocument();
    expect(screen.getByText('42', { selector: 'strong' })).toBeInTheDocument();
  });

  it.each([
    ['length', 'Half a', /cut off by a limit/],
    ['content-filter', '', /declined/],
    ['stop', '', /without an answer/],
  ])('says so when a reply ended with %s', (finishReason, text, notice) => {
    const message = {
      id: '3',
      role: 'assistant' as const,
      metadata: { finishReason },
      parts: [{ type: 'text' as const, text }],
    };
    const { rerender } = render(<Message message={message} active />);
    expect(screen.queryByText(notice)).toBeNull();
    rerender(<Message message={message} />);
    expect(screen.getByText(notice)).toBeInTheDocument();
  });
});
