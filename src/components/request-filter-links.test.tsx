import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { RequestFilterLinks } from './request-filter-links';

function row(name: string) {
  return within(screen.getByRole('navigation', { name }));
}

describe('RequestFilterLinks', () => {
  it('links to each team and status, with All selected by default', () => {
    render(<RequestFilterLinks filters={{}} />);
    const team = row('Filter by team');
    const status = row('Filter by status');

    expect(team.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'All Teams',
      'operations',
      'finance',
      'support',
    ]);
    expect(status.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'All Statuses',
      'Open',
      'In Progress',
      'Done',
    ]);
    expect(team.getByRole('link', { name: 'finance' })).toHaveAttribute(
      'href',
      '/requests?team=finance'
    );
    expect(status.getByRole('link', { name: 'In Progress' })).toHaveAttribute(
      'href',
      '/requests?status=In+Progress'
    );
    expect(team.getByRole('link', { current: true })).toHaveTextContent(
      'All Teams'
    );
  });

  it('keeps the other filter when one changes or is cleared', () => {
    render(
      <RequestFilterLinks filters={{ team: 'finance', status: 'Done' }} />
    );
    const team = row('Filter by team');
    const status = row('Filter by status');

    expect(team.getByRole('link', { current: true })).toHaveTextContent(
      'finance'
    );
    expect(team.getByRole('link', { name: 'support' })).toHaveAttribute(
      'href',
      '/requests?team=support&status=Done'
    );
    expect(team.getByRole('link', { name: 'All Teams' })).toHaveAttribute(
      'href',
      '/requests?status=Done'
    );
    expect(status.getByRole('link', { name: 'All Statuses' })).toHaveAttribute(
      'href',
      '/requests?team=finance'
    );
  });
});
