import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { posthogServer } from './posthog';

const NOW = '2026-01-02T12:00:00.000Z';
const PROJECT = 'https://eu.posthog.com/api/projects/42';

const viewed = {
  id: '1',
  event: 'request_viewed',
  distinct_id: 'visitor-1',
  timestamp: '2026-01-02T11:58:00Z',
  properties: { requestId: 'r1', team: 'it', $ip: '1.2.3.4', $lib: 'web' },
  person: null,
  elements: [],
  elements_chain: '',
};

describe('posthogServer', () => {
  const fakeFetch = vi.fn<typeof fetch>();
  let client: Client;

  async function connect(host: string) {
    client = new Client({ name: 'test', version: '1.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await posthogServer({
      host,
      projectId: '42',
      personalKey: 'phx_secret',
      fetch: fakeFetch,
    }).connect(serverSide);
    await client.connect(clientSide);
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
    fakeFetch.mockReset();
    await connect('https://eu.i.posthog.com');
  });

  afterEach(async () => {
    await client.close();
    vi.useRealTimers();
  });

  function answer(results: unknown[], next: string | null = null) {
    fakeFetch.mockResolvedValueOnce(Response.json({ results, next }));
  }

  async function call(name: string, args: Record<string, unknown> = {}) {
    const { content, isError } = await client.callTool({
      name,
      arguments: args,
    });
    const [block] = content;
    if (block.type !== 'text') throw new Error('Expected a text result');
    return { text: block.text, isError: isError ?? false };
  }

  /** The one URL that was fetched, with its query string apart. */
  function requested() {
    expect(fakeFetch).toHaveBeenCalledOnce();
    const url = new URL(String(fakeFetch.mock.calls[0][0]));
    return {
      url: url.origin + url.pathname,
      params: Object.fromEntries(url.searchParams),
    };
  }

  it('lists three read-only tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'check-event-fired',
      'get-event-definitions',
      'get-events',
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
  });

  it('get-events sends every filter, and the key only in a header', async () => {
    answer([]);
    await call('get-events', {
      event: 'a&b c',
      visitor: 'visitor-1',
      after: '2026-01-01T00:00:00Z',
      before: '2026-01-01T06:00:00+02:00',
    });

    expect(requested()).toEqual({
      url: `${PROJECT}/events/`,
      params: {
        event: 'a&b c',
        distinct_id: 'visitor-1',
        after: '2026-01-01T00:00:00Z',
        before: '2026-01-01T06:00:00+02:00',
        limit: '100',
      },
    });
    const [url, init] = fakeFetch.mock.calls[0];
    expect(String(url)).not.toContain('phx_secret');
    expect(init?.headers).toEqual({ Authorization: 'Bearer phx_secret' });
  });

  it.each([
    [{}, { after: '2026-01-01T12:00:00.000Z' }],
    [
      { before: '2025-06-02T00:00:00Z' },
      { after: '2025-06-01T00:00:00.000Z', before: '2025-06-02T00:00:00Z' },
    ],
  ])('get-events with %j covers 24 hours', async (args, params) => {
    answer([]);
    await call('get-events', args);
    expect(requested().params).toEqual({ ...params, limit: '100' });
  });

  it('get-events returns events without $ properties', async () => {
    answer([viewed], `${PROJECT}/events/?before=x`);
    const { text } = await call('get-events');

    expect(JSON.parse(text)).toEqual({
      events: [
        {
          event: 'request_viewed',
          visitor: 'visitor-1',
          timestamp: '2026-01-02T11:58:00Z',
          properties: { requestId: 'r1', team: 'it' },
        },
      ],
      truncated: true,
    });
  });

  it('get-event-definitions returns the names', async () => {
    answer([
      { id: 'd1', name: 'request_viewed', last_seen_at: NOW, tags: [] },
      { id: 'd2', name: '$pageview', last_seen_at: null },
    ]);
    const { text } = await call('get-event-definitions');

    expect(requested()).toEqual({
      url: `${PROJECT}/event_definitions/`,
      params: { limit: '100' },
    });
    expect(JSON.parse(text)).toEqual({
      definitions: [
        { name: 'request_viewed', lastSeenAt: NOW },
        { name: '$pageview', lastSeenAt: null },
      ],
      truncated: false,
    });
  });

  it('check-event-fired says yes, with the time', async () => {
    answer([viewed]);
    const { text } = await call('check-event-fired', {
      event: 'request_viewed',
      minutes: 5,
    });

    expect(requested()).toEqual({
      url: `${PROJECT}/events/`,
      params: {
        event: 'request_viewed',
        after: '2026-01-02T11:55:00.000Z',
        limit: '1',
      },
    });
    expect(text).toBe(
      'Yes, request_viewed was captured in the last 5 minutes, most recently at 2026-01-02T11:58:00Z.'
    );
  });

  it('check-event-fired says no', async () => {
    answer([]);
    expect(
      await call('check-event-fired', { event: 'request_viewed', minutes: 1 })
    ).toEqual({
      isError: false,
      text: 'No, request_viewed was not captured in the last minute.',
    });
  });

  it.each([
    ['https://us.i.posthog.com', 'https://us.posthog.com'],
    ['https://eu.i.posthog.com.', 'https://eu.posthog.com'],
    ['https://eu.posthog.com/', 'https://eu.posthog.com'],
    ['http://localhost:8000', 'http://localhost:8000'],
  ])('reads from the API host for %s', async (host, origin) => {
    await client.close();
    await connect(host);
    answer([]);
    await call('get-event-definitions');
    expect(requested().url).toBe(
      `${origin}/api/projects/42/event_definitions/`
    );
  });

  it.each([
    ['get-events', {}],
    ['get-event-definitions', {}],
    ['check-event-fired', { event: 'request_viewed' }],
  ])('%s returns a refusal as an error, not as a no', async (name, args) => {
    fakeFetch.mockResolvedValueOnce(
      Response.json({ detail: 'missing scope query:read' }, { status: 403 })
    );
    const { text, isError } = await call(name, args);
    expect(isError).toBe(true);
    expect(text).toContain('403');
    expect(text).toContain('missing scope query:read');
  });

  it('says why a connection failed', async () => {
    fakeFetch.mockRejectedValueOnce(
      new TypeError('fetch failed', { cause: new Error('ENOTFOUND') })
    );
    expect(await call('get-events')).toEqual({
      isError: true,
      text: 'fetch failed: ENOTFOUND',
    });
  });
});
