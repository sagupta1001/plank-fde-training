import { afterEach, describe, expect, it, vi } from 'vitest';
import * as db from '@/lib/db';
import { GET } from './route';
import { HealthErrorResponseSchema, HealthResponseSchema } from './types';

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: vi.fn(),
}));

// Runs against the in-memory database, so it checks only the report. To check
// that a server can reach its database, open /api/health after a deploy.
describe('GET /api/health', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs SELECT 1 and returns 200 when the database answers', async () => {
    const query = vi.spyOn(db, 'query');

    const response = await GET();

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(await response.json()).status).toBe('ok');
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('returns 503 without the reason when the database is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db.internal down'));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(HealthErrorResponseSchema.parse(await response.json())).toEqual({
      error: 'Database unreachable',
    });
  });
});
