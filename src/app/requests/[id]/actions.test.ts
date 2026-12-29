import { refresh } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { track } from '@/lib/analytics';
import { query } from '@/lib/db';
import { type WorkRequest } from '@/lib/request-model';
import { createRequest, getRequest } from '@/lib/requests';
import { setStatus } from './actions';

vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  refresh: vi.fn(),
}));

describe('setStatus', () => {
  beforeEach(async () => {
    vi.mocked(refresh).mockReset();
    vi.mocked(track).mockReset();
    await query('DELETE FROM requests');
  });

  it('updates the status and refreshes the page', async () => {
    const { id } = await createRequest({ title: 'Laptop', details: 'x' });

    await setStatus(id, 'In Progress');

    expect((await getRequest(id))?.status).toBe('In Progress');
    expect(refresh).toHaveBeenCalledOnce();
    expect(vi.mocked(track).mock.calls).toEqual([
      [
        'request_status_changed',
        {
          requestId: id,
          team: 'General',
          status: 'In Progress',
          previousStatus: 'Open',
        },
      ],
    ]);
  });

  it('does not track a status that the request already had', async () => {
    const { id } = await createRequest({ title: 'Laptop', details: 'x' });

    await setStatus(id, 'Open');

    expect(refresh).toHaveBeenCalledOnce();
    expect(track).not.toHaveBeenCalled();
  });

  it('rejects an unknown status without changing the request', async () => {
    const { id } = await createRequest({ title: 'Laptop', details: 'x' });

    await expect(
      setStatus(id, 'Cancelled' as WorkRequest['status'])
    ).rejects.toThrow();

    expect((await getRequest(id))?.status).toBe('Open');
    expect(refresh).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('responds with not found for an unknown request', async () => {
    await expect(setStatus('missing', 'Done')).rejects.toThrow(
      'NEXT_HTTP_ERROR_FALLBACK;404'
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
