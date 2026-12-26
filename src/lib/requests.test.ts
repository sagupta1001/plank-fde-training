import { describe, expect, it } from 'vitest';
import {
  createRequest,
  getRequest,
  listRequests,
  listNewestRequests,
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
