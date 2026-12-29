import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import type { WorkRequest } from '@/lib/request-model';
import { RequestsTable } from './requests-table';

const request: WorkRequest = {
  id: '3f0c8b1e-6f0e-4c53-9d3f-0a4d1c2b7e55',
  title: 'Refund for order 4411',
  details: 'Customer was charged twice',
  team: 'finance',
  priority: 'Medium',
  status: 'In Progress',
  createdAt: '2026-12-26T10:00:00.000Z',
};

describe('RequestsTable', () => {
  it('links to the new request form when there are no requests', () => {
    render(<RequestsTable requests={[]} />);
    expect(screen.getByText('No requests found.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Create a request' })
    ).toHaveAttribute('href', '/requests/new');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows each request in order, with Medium labelled Normal', () => {
    render(
      <RequestsTable
        requests={[
          request,
          {
            ...request,
            id: 'second',
            title: 'Badge printer',
            priority: 'High',
          },
        ]}
      />
    );
    const [, first, second] = screen.getAllByRole('row');

    expect(
      within(first).getByRole('link', { name: request.title })
    ).toHaveAttribute('href', `/requests/${request.id}`);
    expect(within(first).getByText('finance')).toBeInTheDocument();
    expect(within(first).getByText('Normal')).toBeInTheDocument();
    expect(within(first).getByText('In Progress')).toBeInTheDocument();
    expect(within(second).getByText('Badge printer')).toBeInTheDocument();
    expect(within(second).getByText('High')).toBeInTheDocument();
  });
});
