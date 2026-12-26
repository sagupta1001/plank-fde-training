import { describe, expect, it } from 'vitest';
import {
  createRequest,
  getRequest,
  listRequests,
  listNewestRequests,
  RequestFiltersSchema,
  updateRequestStatus,
} from './requests';

describe('requests', () => {
  it('should create and list requests', async () => {
    const request = createRequest({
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
    expect(request.id).toBeDefined();

    const requests = await listRequests();
    expect(requests).toContainEqual(request);
  });

  it('should apply default values', () => {
    const request = createRequest({
      title: 'Minimal Request',
      details: 'Minimal details',
    });

    expect(request.team).toBe('General');
    expect(request.priority).toBe('Medium');
  });

  it('should reject invalid requests', () => {
    expect(() =>
      createRequest({
        title: '',
        details: '',
      })
    ).toThrow();
  });
});

describe('listNewestRequests', () => {
  it('returns the most recently created request first', async () => {
    const older = createRequest({ title: 'Older', details: 'x' });
    const newer = createRequest({ title: 'Newer', details: 'x' });

    const ids = (await listNewestRequests()).map((r) => r.id);
    expect(ids.slice(0, 2)).toEqual([newer.id, older.id]);
  });

  it('returns only requests matching every given filter', async () => {
    const add = (team: string, status: 'Open' | 'Done') =>
      createRequest({ title: 'Filtered', details: 'x', team }, status).id;
    const financeOpen = add('finance', 'Open');
    const financeDone = add('finance', 'Done');
    const supportDone = add('support', 'Done');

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

describe('RequestFiltersSchema', () => {
  it('keeps known values', () => {
    const query = { team: 'finance', status: 'In Progress' };
    expect(RequestFiltersSchema.parse(query)).toEqual(query);
  });

  it('ignores unknown, repeated and unrelated values', () => {
    expect(
      RequestFiltersSchema.parse({ team: 'nope', status: 'Done', page: '2' })
    ).toEqual({ status: 'Done' });
    expect(
      RequestFiltersSchema.parse({ team: ['finance', 'support'], status: '' })
    ).toEqual({});
    expect(RequestFiltersSchema.parse({})).toEqual({});
  });
});

describe('getRequest', () => {
  it('returns the request with the given id', async () => {
    const request = createRequest({ title: 'Laptop', details: 'x' });
    createRequest({ title: 'Monitor', details: 'x' });

    expect(await getRequest(request.id)).toEqual(request);
  });

  it('returns undefined for an unknown id', async () => {
    expect(await getRequest('unknown')).toBeUndefined();
  });
});

describe('updateRequestStatus', () => {
  it('changes only the status of the matching request', async () => {
    const target = createRequest({ title: 'Target', details: 'x' });
    const other = createRequest({ title: 'Other', details: 'x' });

    const updated = updateRequestStatus(target.id, 'Done');

    expect(updated).toEqual({ ...target, status: 'Done' });
    expect(await getRequest(target.id)).toEqual(updated);
    expect(await getRequest(other.id)).toEqual(other);
  });

  it('returns undefined for an unknown ID', async () => {
    expect(updateRequestStatus('missing', 'Done')).toBeUndefined();
    expect(await getRequest('missing')).toBeUndefined();
  });
});
