import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { visitorId } from './visitor';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));

describe('visitorId', () => {
  it.each([
    ['the ID in the cookie', 'theme=dark; visitor=visitor-1', 'visitor-1'],
    ['undefined without the cookie', 'theme=dark', undefined],
    ['undefined for an empty cookie', 'visitor=', undefined],
  ])('returns %s', async (_, cookie, expected) => {
    const request = new NextRequest('https://workbot.test/api/chat', {
      headers: { cookie },
    });
    vi.mocked(cookies).mockResolvedValue(
      request.cookies as unknown as Awaited<ReturnType<typeof cookies>>
    );

    expect(await visitorId()).toBe(expected);
  });
});
