import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import type { WorkRequest } from '@/lib/request-model';
import { RequestDetail } from './request-detail';

const request: WorkRequest = {
  id: '3f0c8b1e-6f0e-4c53-9d3f-0a4d1c2b7e55',
  title: 'Refund for order 4411',
  details: 'Customer was charged twice',
  team: 'finance',
  priority: 'Medium',
  status: 'In Progress',
  createdAt: '2026-12-26T10:00:00.000Z',
};

describe('RequestDetail', () => {
  it('shows every detail, with Medium labelled Normal', () => {
    render(<RequestDetail request={request} />);

    expect(
      screen.getByRole('heading', { level: 1, name: request.title })
    ).toBeInTheDocument();
    expect(screen.getByText(request.details)).toBeInTheDocument();
    for (const label of ['finance', 'Normal priority', 'In Progress']) {
      expect(screen.getByText(label)).toHaveAttribute('data-slot', 'badge');
    }
    expect(screen.getByText('26 Dec 2026')).toHaveAttribute(
      'datetime',
      request.createdAt
    );
  });
});
