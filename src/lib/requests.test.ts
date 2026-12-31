import { beforeEach, describe, expect, it } from 'vitest';
import { query } from './db';
import {
  createRequest,
  getRequest,
  listRequests,
  listNewestRequests,
  requestSummary,
  updateRequest,
} from './requests';

beforeEach(async () => {
  await query('DELETE FROM requests');
});

describe('requests', () => {
  it('should create and list requests', async () => {
    const request = await createRequest({
      title: '  New Request  ',
      details: '  Some details  ',
      team: 'Engineering',
      priority: 'High',
    });

    expect(request.title).toBe('New Request');
    expect(request.details).toBe('Some details');
    expect(request.team).toBe('Engineering');
    expect(request.priority).toBe('High');
    expect(request.status).toBe('Open');
    expect(request.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(request.createdAt).toISOString()).toBe(request.createdAt);

    const requests = await listRequests();
    expect(requests).toContainEqual(request);
  });

  it('should apply default values', async () => {
    const request = await createRequest({
      title: 'Minimal Request',
      details: 'Minimal details',
    });

    expect(request.team).toBe('General');
    expect(request.priority).toBe('Medium');
  });

  it('should reject invalid requests', async () => {
    await expect(
      createRequest({
        title: '',
        details: '',
      })
    ).rejects.toThrow();
  });
});

describe('stored rows', () => {
  it('are rejected when they do not match the WorkRequest schema', async () => {
    const { id } = await createRequest({ title: 'Laptop', details: 'x' });
    await query("UPDATE requests SET priority = 'Urgent' WHERE id = $1", [id]);

    await expect(getRequest(id)).rejects.toThrow('priority');
    await expect(listRequests()).rejects.toThrow('priority');
    await expect(listNewestRequests()).rejects.toThrow('priority');
    await expect(updateRequest(id, { status: 'Done' })).rejects.toThrow(
      'priority'
    );
  });
});

describe('listNewestRequests', () => {
  it('returns the most recently created request first', async () => {
    const older = await createRequest({ title: 'Older', details: 'x' });
    const newer = await createRequest({ title: 'Newer', details: 'x' });

    const ids = (await listNewestRequests()).map((r) => r.id);
    expect(ids).toEqual([newer.id, older.id]);
  });

  it('orders by creation date, then by the order they were added', async () => {
    const add = async (createdAt: string) =>
      (await createRequest({ title: 'Dated', details: 'x', createdAt })).id;
    const newest = await add('2026-03-01T00:00:00.000Z');
    const first = await add('2026-01-01T00:00:00.000Z');
    const second = await add('2026-01-01T00:00:00.000Z');

    expect((await listNewestRequests()).map((r) => r.id)).toEqual([
      newest,
      second,
      first,
    ]);
    expect((await listRequests()).map((r) => r.id)).toEqual([
      newest,
      first,
      second,
    ]);
  });

  it('returns only requests matching every given filter', async () => {
    const add = async (team: string, status: 'Open' | 'Done') =>
      (await createRequest({ title: 'Filtered', details: 'x', team }, status))
        .id;
    const financeOpen = await add('finance', 'Open');
    const financeDone = await add('finance', 'Done');
    const supportDone = await add('support', 'Done');

    const ids = async (filters: Parameters<typeof listNewestRequests>[0]) =>
      (await listNewestRequests(filters)).map((r) => r.id);

    expect(await ids({ team: 'finance' })).toEqual([financeDone, financeOpen]);
    expect(await ids({ status: 'Done' })).toEqual([supportDone, financeDone]);
    expect(await ids({ team: 'finance', status: 'Done' })).toEqual([
      financeDone,
    ]);
    expect(await ids({ team: 'operations' })).toEqual([]);
  });
});

describe('requestSummary', () => {
  it('counts the requests by status, team and priority', async () => {
    const add = (
      team: string,
      priority: 'Low' | 'High',
      status: 'Open' | 'Done'
    ) => createRequest({ title: 'x', details: 'x', team, priority }, status);
    await add('finance', 'High', 'Open');
    await add('support', 'Low', 'Open');
    await add('support', 'High', 'Done');

    const summary = await requestSummary();
    expect(summary).toMatchObject({
      total: 3,
      byStatus: { Open: 2, 'In Progress': 0, Done: 1 },
      byPriority: { Low: 1, Medium: 0, High: 2 },
    });
    expect(Object.entries(summary.byTeam)).toEqual([
      ['support', 2],
      ['finance', 1],
    ]);
  });

  it('holds the 10 latest requests, newest first, without details', async () => {
    for (let n = 1; n <= 11; n++) {
      await createRequest({ title: `Request ${n}`, details: 'Long text' });
    }
    const { total, latest } = await requestSummary();
    expect(total).toBe(11);
    expect(latest.map(({ title }) => title)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Request ${11 - i}`)
    );
    expect(latest[0]).not.toHaveProperty('details');
  });

  it('caps the text that goes to the model', async () => {
    for (let n = 0; n < 22; n++) {
      await createRequest({
        title: 'x'.repeat(5000),
        details: 'x',
        team: `${n}`.padEnd(5000, 'x'),
      });
    }
    const { byTeam, latest } = await requestSummary();
    expect(Object.keys(byTeam)).toHaveLength(21);
    expect(byTeam['Other teams']).toBe(2);
    expect(JSON.stringify({ byTeam, latest }).length).toBeLessThan(10_000);
  });

  it('is all zeros when there are no requests', async () => {
    expect(await requestSummary()).toEqual({
      total: 0,
      byStatus: { Open: 0, 'In Progress': 0, Done: 0 },
      byTeam: {},
      byPriority: { Low: 0, Medium: 0, High: 0 },
      latest: [],
    });
  });
});

describe('getRequest', () => {
  it('returns the request with the given id', async () => {
    const request = await createRequest({ title: 'Laptop', details: 'x' });
    await createRequest({ title: 'Monitor', details: 'x' });

    expect(await getRequest(request.id)).toEqual(request);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await getRequest('unknown')).toBeUndefined();
    expect(await getRequest(crypto.randomUUID())).toBeUndefined();
  });
});

describe('updateRequest', () => {
  it('changes only the status of the matching request', async () => {
    const target = await createRequest({ title: 'Target', details: 'x' });
    const other = await createRequest({ title: 'Other', details: 'x' });

    const updated = await updateRequest(target.id, { status: 'Done' });

    expect(updated).toEqual({
      request: { ...target, status: 'Done' },
      previousStatus: 'Open',
    });
    expect(await getRequest(target.id)).toEqual(updated?.request);
    expect(await getRequest(other.id)).toEqual(other);
  });

  it('returns undefined for an unknown ID', async () => {
    const change = { status: 'Done' } as const;
    expect(await updateRequest('missing', change)).toBeUndefined();
    expect(await updateRequest(crypto.randomUUID(), change)).toBeUndefined();
  });
});
