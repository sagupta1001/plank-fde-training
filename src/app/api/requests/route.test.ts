import { describe, it, expect } from 'vitest';
import { GET, POST } from './route';
import {
  RequestsResponseSchema,
  CreateRequestResponseSchema,
  ErrorResponseSchema,
} from './types';

describe('GET /api/requests', () => {
  it('should return all requests validated by response schema', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const data = await response.json();
    const parsed = RequestsResponseSchema.safeParse(data);
    expect(parsed.success).toBe(true);
  });
});

describe('POST /api/requests', () => {
  it('should create a valid request and return it validated by response schema with 201', async () => {
    const req = new Request('http://localhost/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Test API Request',
        details: 'Testing API endpoint creation',
        team: 'Engineering',
        priority: 'High',
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(201);
    const data = await response.json();
    const parsed = CreateRequestResponseSchema.safeParse(data);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.request.title).toBe('Test API Request');
  });

  it('should return 400 for invalid POST payloads', async () => {
    const req = new Request('http://localhost/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '',
        details: '',
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
    const data = await response.json();
    // Parse error response through error schema
    const parsed = ErrorResponseSchema.safeParse(data);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.error).toBeDefined();
    expect(parsed.data?.issues).toBeDefined();
  });

  it('should return 415 for missing or unsupported Content-Type', async () => {
    const req = new Request('http://localhost/api/requests', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Test',
        details: 'details',
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(415);
  });
});
