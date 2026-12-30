import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Markdown } from './markdown';

describe('Markdown', () => {
  it('renders headings, lists, links and tables', () => {
    render(
      <Markdown>
        {[
          '## Limits',
          '- First\n- Second',
          'See [Travel](/policies/travel).',
          '| Item | Limit |\n| --- | --- |\n| Meals | $75 |',
        ].join('\n\n')}
      </Markdown>
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Limits' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Travel' })).toHaveAttribute(
      'href',
      '/policies/travel'
    );
    expect(
      screen.getByRole('columnheader', { name: 'Limit' })
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '$75' })).toBeInTheDocument();
  });

  it('does not render raw HTML', () => {
    const { container } = render(
      <Markdown>{'Text <img src="x" onerror="alert(1)">'}</Markdown>
    );
    expect(container.querySelector('img')).toBeNull();
  });

  it('highlights code in a block that can be copied', () => {
    const { container } = render(
      <Markdown>{'```ts\nconst a = 1;\n```'}</Markdown>
    );
    expect(container.querySelector('pre .hljs-keyword')).toHaveTextContent(
      'const'
    );
    expect(
      screen.getByRole('button', { name: 'Copy code' })
    ).toBeInTheDocument();
  });

  it('links to an image instead of loading it', () => {
    const { container } = render(
      <Markdown>{'![Chart](https://example.com/a.png?q=secret)'}</Markdown>
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: 'Chart' })).toHaveAttribute(
      'href',
      'https://example.com/a.png?q=secret'
    );
  });
});
