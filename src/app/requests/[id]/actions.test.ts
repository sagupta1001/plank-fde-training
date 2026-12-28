import { refresh } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequest, getRequest, type WorkRequest } from '@/lib/requests';
import { setStatus } from './actions';

vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  refresh: vi.fn(),
}));

describe('setStatus', () => {
  beforeEach(() => {
    vi.mocked(refresh).mockReset();
    globalThis.__requests__ = [];
  });

  it('updates the status and refreshes the page', async () => {
    const { id } = createRequest({ title: 'Laptop', details: 'x' });

    await setStatus(id, 'In Progress');

    expect((await getRequest(id))?.status).toBe('In Progress');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('rejects an unknown status without changing the request', async () => {
    const { id } = createRequest({ title: 'Laptop', details: 'x' });

    await expect(
      setStatus(id, 'Cancelled' as WorkRequest['status'])
    ).rejects.toThrow();

    expect((await getRequest(id))?.status).toBe('Open');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('responds with not found for an unknown request', async () => {
    await expect(setStatus('missing', 'Done')).rejects.toThrow(
      'NEXT_HTTP_ERROR_FALLBACK;404'
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
