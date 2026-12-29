import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { setStatus } from '@/app/requests/[id]/actions';
import { STATUSES } from '@/lib/request-model';
import { StatusButtons } from './status-buttons';

vi.mock('@/app/requests/[id]/actions', () => ({ setStatus: vi.fn() }));

describe('StatusButtons', () => {
  it.each(STATUSES)('offers every status except the current %s', (current) => {
    render(<StatusButtons request={{ id: 'request-1', status: current }} />);

    const labels = screen
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(labels).toEqual(
      STATUSES.filter((status) => status !== current).map(
        (status) => `Mark ${status.toLowerCase()}`
      )
    );
  });

  it('sets the status of the clicked button', async () => {
    render(<StatusButtons request={{ id: 'request-1', status: 'Open' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }));

    await waitFor(() => expect(setStatus).toHaveBeenCalledOnce());
    expect(vi.mocked(setStatus).mock.calls[0].slice(0, 2)).toEqual([
      'request-1',
      'Done',
    ]);
  });
});
