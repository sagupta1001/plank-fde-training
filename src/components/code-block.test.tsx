import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CodeBlock } from './code-block';

const useClipboard = (writeText: (text: string) => Promise<void>) =>
  vi.stubGlobal('navigator', { clipboard: { writeText } });

const block = (
  <CodeBlock>
    <code>
      <span className="hljs-keyword">const</span> a = 1;
    </code>
  </CodeBlock>
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CodeBlock', () => {
  it('copies the code without the highlighting markup', async () => {
    const writeText = vi.fn(async () => {});
    useClipboard(writeText);
    render(block);

    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible();
    expect(writeText).toHaveBeenCalledWith('const a = 1;');
  });

  it('does not claim a copy that the browser refused', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('Not allowed');
    });
    useClipboard(writeText);
    render(block);

    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
  });
});
