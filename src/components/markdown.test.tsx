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
});
