import { refresh } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequest, getRequest } from '@/lib/requests';
import { changeRequestStatus } from './actions';

vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  refresh: vi.fn(),
}));

function toFormData(id: string, status: string) {
  const formData = new FormData();
  formData.set('id', id);
  formData.set('status', status);
  return formData;
}

describe('changeRequestStatus', () => {
  beforeEach(() => {
    vi.mocked(refresh).mockReset();
    globalThis.__requests__ = [];
  });

  it('updates the status and refreshes the page', async () => {
    const { id } = createRequest({ title: 'Laptop', details: 'x' });

    await changeRequestStatus(toFormData(id, 'In Progress'));

    expect((await getRequest(id))?.status).toBe('In Progress');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('rejects an unknown status without changing the request', async () => {
    const { id } = createRequest({ title: 'Laptop', details: 'x' });

    await expect(
      changeRequestStatus(toFormData(id, 'Cancelled'))
    ).rejects.toThrow();

    expect((await getRequest(id))?.status).toBe('Open');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('responds with not found for an unknown request', async () => {
    await expect(
      changeRequestStatus(toFormData('missing', 'Done'))
    ).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    expect(refresh).not.toHaveBeenCalled();
  });
});
