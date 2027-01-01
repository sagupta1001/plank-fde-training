import { NextResponse, type NextRequest } from 'next/server';

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/**
 * Gives each visitor a random ID, so that analytics can link the steps one
 * visitor takes without knowing who they are, and WorkBot can remember them.
 * Each visit renews the cookie, so that only an unused one expires.
 */
export function proxy(request: NextRequest) {
  const visitor = request.cookies.get('visitor')?.value || crypto.randomUUID();
  // Also added to this request, so that the first page can already read it.
  request.cookies.set('visitor', visitor);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set('visitor', visitor, {
    httpOnly: true,
    maxAge: ONE_YEAR_IN_SECONDS,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
  });
  return response;
}

export const config = {
  // Everything except the API, Next.js's own files and the two favicons.
  matcher: ['/((?!api/|_next/|favicon\\.ico|icon\\.svg).*)'],
};
