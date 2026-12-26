import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATUSES } from '@/lib/requests';
import { StatusButtons } from './status-buttons';

describe('StatusButtons', () => {
  it.each(STATUSES)('offers every status except the current %s', (current) => {
    render(<StatusButtons request={{ id: 'request-1', status: current }} />);

    const values = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('value'));
    expect(values).toEqual(STATUSES.filter((status) => status !== current));
  });

  it('labels each button with the status it moves to', () => {
    render(<StatusButtons request={{ id: 'request-1', status: 'Open' }} />);

    expect(
      screen.getAllByRole('button').map((button) => button.textContent)
    ).toEqual(['Mark in progress', 'Mark done']);
  });
});
