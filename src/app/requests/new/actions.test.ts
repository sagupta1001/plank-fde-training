import { redirect } from 'next/navigation';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { listRequests } from '@/lib/requests';
import { submitRequest } from './actions';

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

const valid = {
  title: 'Laptop',
  details: 'For a new starter',
  team: 'operations',
  priority: 'High',
};

function toFormData(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

describe('submitRequest', () => {
  beforeEach(() => {
    vi.mocked(redirect).mockReset();
    globalThis.__requests__ = [];
  });

  it('stores a valid request and redirects to the list', async () => {
    await submitRequest(null, toFormData(valid));

    expect(await listRequests()).toEqual([expect.objectContaining(valid)]);
    expect(redirect).toHaveBeenCalledWith('/requests');
  });

  it('returns each error under its field, with the entered values', async () => {
    const values = { ...valid, title: '   ', priority: 'Urgent' };
    const state = await submitRequest(null, toFormData(values));

    expect(state?.errors).toEqual({
      title: ['Title is required'],
      priority: [expect.any(String)],
    });
    expect(state?.values).toEqual(values);
    expect(await listRequests()).toEqual([]);
    expect(redirect).not.toHaveBeenCalled();
  });
});
