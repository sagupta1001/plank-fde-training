import { describe, expect, it } from 'vitest';
import { createRequest, listRequests } from './requests';

describe('requests', () => {
  it('should create and list requests', () => {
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

    const requests = listRequests();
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
