import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { track } from './analytics';
import { env } from './env';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn(), connection: vi.fn() }));

const HASH = createHash('sha256').update('visitor-1').digest('hex');

const properties = { requestId: 'request-1', team: 'finance' };

function setVisitor(value?: string) {
  vi.mocked(cookies).mockResolvedValue({
    get: () => (value ? { name: 'visitor', value } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

/** Runs what was passed to after(), as Next.js does after the response. */
async function finishResponse() {
  for (const [task] of vi.mocked(after).mock.calls) {
    await (task as () => Promise<void>)();
  }
}

describe('track', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    env.POSTHOG_KEY = 'phc_test';
    env.POSTHOG_HOST = undefined;
    setVisitor('visitor-1');
    vi.mocked(after).mockReset();
    fetchMock.mockReset().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    env.POSTHOG_KEY = undefined;
    env.POSTHOG_HOST = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('posts the event only after the response is finished', async () => {
    await track('request_submitted', properties);
    expect(fetchMock).not.toHaveBeenCalled();

    await finishResponse();

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://us.i.posthog.com/i/v0/e/');
    expect(JSON.parse(String(init?.body))).toEqual({
      api_key: 'phc_test',
      event: 'request_submitted',
      // The SHA-256 of visitor-1, because the ID itself opens the memories.
      distinct_id: HASH,
      timestamp: expect.any(String),
      properties: {
        ...properties,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    });
  });

  it('records when the event happened, not when it was sent', async () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
    try {
      await track('request_submitted', properties);
      vi.setSystemTime(new Date('2026-01-01T00:00:05Z'));
      await finishResponse();
    } finally {
      vi.useRealTimers();
    }

    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.timestamp).toBe('2026-01-01T00:00:00.000Z');
  });

  it('uses POSTHOG_HOST when it is set', async () => {
    env.POSTHOG_HOST = 'https://eu.i.posthog.com';
    await track('request_form_viewed');
    await finishResponse();
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://eu.i.posthog.com/i/v0/e/'
    );
  });

  it('does nothing without a key or a visitor', async () => {
    env.POSTHOG_KEY = undefined;
    await track('request_viewed', properties);
    env.POSTHOG_KEY = 'phc_test';
    setVisitor(undefined);
    await track('request_viewed', properties);

    expect(after).not.toHaveBeenCalled();
  });

  it.each([
    ['PostHog is unreachable', () => Promise.reject(new Error('offline'))],
    [
      'PostHog refuses the event',
      () => Promise.resolve(new Response('', { status: 401 })),
    ],
  ])('logs and carries on when %s', async (_, answer) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockImplementation(answer);

    await track('request_viewed', properties);
    await expect(finishResponse()).resolves.toBeUndefined();

    expect(log).toHaveBeenCalledOnce();
  });
});
