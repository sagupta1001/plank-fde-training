import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from './db';
import { isDatabaseReachable } from './health';

describe('isDatabaseReachable', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is true when the database answers', async () => {
    expect(await isDatabaseReachable()).toBe(true);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('is false, and logs the reason, when the query fails', async () => {
    const error = new Error('connect ECONNREFUSED');
    vi.spyOn(db, 'query').mockRejectedValueOnce(error);

    expect(await isDatabaseReachable()).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('is false when the database never answers', async () => {
    vi.useFakeTimers();
    vi.spyOn(db, 'query').mockReturnValueOnce(new Promise(() => {}));

    const reachable = isDatabaseReachable();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await reachable).toBe(false);
  });
});
