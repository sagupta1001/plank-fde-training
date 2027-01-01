// @vitest-environment node
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

describe('proxy', () => {
  it('gives a new visitor a random ID that the page can read too', () => {
    const response = proxy(new NextRequest('https://workbot.test/requests'));

    const cookie = response.cookies.get('visitor');
    expect(cookie?.value).toMatch(UUID);
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
    // How Next.js passes changed request headers on to the page.
    expect(response.headers.get('x-middleware-request-cookie')).toContain(
      `visitor=${cookie?.value}`
    );
  });

  it('keeps and renews the ID of a returning visitor', () => {
    const response = proxy(
      new NextRequest('https://workbot.test/', {
        headers: { cookie: 'visitor=known' },
      })
    );
    expect(response.cookies.get('visitor')).toMatchObject({
      value: 'known',
      maxAge: 60 * 60 * 24 * 365,
    });
  });

  it.each([
    ['/', true],
    ['/requests/new', true],
    ['/api/health', false],
    ['/_next/static/app.js', false],
    ['/favicon.ico', false],
    ['/icon.svg', false],
  ])('matches %s: %s', (path, matches) => {
    expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(matches);
  });
});
