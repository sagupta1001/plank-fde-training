import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PoliciesTable } from './policies-table';

describe('PoliciesTable', () => {
  it('links each policy to its page, with its owner and date', () => {
    render(
      <PoliciesTable
        policies={[
          {
            slug: 'customer-refunds',
            title: 'Customer refunds',
            owner: 'Support',
            updated: '2026-06-30',
          },
          {
            slug: 'data-retention',
            title: 'Data retention',
            owner: 'IT',
            updated: '2026-05-18',
          },
        ]}
      />
    );
    const [, first, second] = screen.getAllByRole('row');

    expect(
      within(first).getByRole('link', { name: 'Customer refunds' })
    ).toHaveAttribute('href', '/policies/customer-refunds');
    expect(within(first).getByText('Support')).toBeInTheDocument();
    expect(within(first).getByText('2026-06-30')).toBeInTheDocument();
    expect(
      within(second).getByRole('link', { name: 'Data retention' })
    ).toHaveAttribute('href', '/policies/data-retention');
  });
});
