import { render, screen } from '@testing-library/react';
import type { ToolUIPart } from 'ai';
import { describe, expect, it } from 'vitest';
import { ToolCall } from './tool-call';

const call = {
  type: 'tool-calculator',
  toolCallId: '1',
  input: { expression: '6 * 7' },
} as const;

const running: ToolUIPart = { ...call, state: 'input-available' };

describe('ToolCall', () => {
  it.each<[string, ToolUIPart, string, string]>([
    ['Running', running, 'Input', '"expression": "6 * 7"'],
    [
      'Done',
      { ...call, state: 'output-available', output: '42' },
      'Output',
      '42',
    ],
    [
      'Failed',
      { ...call, state: 'output-error', errorText: 'Cannot divide by zero' },
      'Error',
      'Cannot divide by zero',
    ],
  ])('labels a call as %s', (label, part, title, text) => {
    render(<ToolCall part={part} active />);
    expect(screen.getByText('calculator')).toBeInTheDocument();
    expect(screen.getByText('6 * 7')).toBeInTheDocument();
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(title).nextSibling).toHaveTextContent(text);
  });

  it('labels a call as stopped when its reply ended without a result', () => {
    render(<ToolCall part={running} active={false} />);
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    expect(screen.getByText(/may still have been done/)).toBeInTheDocument();
  });

  it('starts collapsed', () => {
    render(<ToolCall part={running} active />);
    expect(screen.getByRole('group')).not.toHaveAttribute('open');
  });
});
