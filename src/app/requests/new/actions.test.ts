import { redirect } from 'next/navigation';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import * as db from '@/lib/db';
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
  beforeEach(async () => {
    vi.mocked(redirect).mockReset();
    await db.query('DELETE FROM requests');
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

  it('hides the reason when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db.internal down'));

    const state = await submitRequest(null, toFormData(valid));

    expect(state).toEqual({
      values: valid,
      error: 'Failed to create request. Please try again.',
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});
