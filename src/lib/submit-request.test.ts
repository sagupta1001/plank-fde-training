import { afterEach, describe, expect, it, vi } from 'vitest';
import { submitRequest } from './submit-request';

const request = {
  id: '3f0e8a52-6c1d-4b7e-9a34-5d2f1c8b7e60',
  title: 'Onboard Northwind',
  details: 'Net 30',
  team: 'finance',
  priority: 'Medium',
  status: 'Open',
  createdAt: '2026-12-31T00:00:00.000Z',
};

function stubFetch(answer: () => Response) {
  const fetch = vi.fn(async (...args: [string, RequestInit]) => {
    void args;
    return answer();
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('submitRequest', () => {
  it('posts the values, with the defaults for the empty ones', async () => {
    const fetch = stubFetch(() => Response.json({ request }, { status: 201 }));
    const result = await submitRequest({
      title: ' Onboard Northwind ',
      details: 'Net 30',
      team: 'finance',
      priority: null,
    });
    expect(result).toEqual({
      status: 'filed',
      id: request.id,
      title: request.title,
    });
    const [url, { body }] = fetch.mock.calls[0];
    expect(url).toBe('/api/requests');
    expect(JSON.parse(String(body))).toEqual({
      title: 'Onboard Northwind',
      details: 'Net 30',
      team: 'finance',
      priority: 'Medium',
    });
  });

  it('adds other fields to the details, without the empty ones', async () => {
    const fetch = stubFetch(() => Response.json({ request }, { status: 201 }));
    await submitRequest({
      title: 'x',
      details: null,
      'Contact email': 'ann@example.com',
      Phone: '',
      Urgent: true,
    });
    expect(JSON.parse(String(fetch.mock.calls[0][1].body)).details).toBe(
      'Contact email: ann@example.com\nUrgent: Yes'
    );
  });

  it('warns that a request without an answer may be filed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async () => {
      throw new DOMException('Timed out', 'TimeoutError');
    });
    expect(await submitRequest({ title: 'x', details: 'x' })).toMatchObject({
      status: 'failed',
      message: expect.stringContaining('may have been filed'),
    });
  });

  it('names the required fields that are empty, and posts nothing', async () => {
    const fetch = stubFetch(() => Response.json({}));
    expect(await submitRequest({ title: null })).toEqual({
      status: 'failed',
      message: 'Title is required. Details are required',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [
      'the reason that the API gives',
      () => Response.json({ error: 'Invalid request data' }, { status: 400 }),
      'Invalid request data',
    ],
    [
      'a general message when the server breaks',
      () => new Response('Internal Server Error', { status: 500 }),
      'The request could not be filed. Please try again.',
    ],
  ])('returns %s', async (_, answer, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(answer);
    expect(await submitRequest({ title: 'x', details: 'x' })).toEqual({
      status: 'failed',
      message,
    });
  });
});
