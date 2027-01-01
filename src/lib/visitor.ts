import { cookies } from 'next/headers';

/**
 * The random ID that the proxy gave this browser. An API request can come
 * without one, because the proxy skips /api. Never replace undefined with a
 * shared ID: that would mix what different strangers said.
 */
export async function visitorId(): Promise<string | undefined> {
  // An empty cookie is no ID either, or all who send one would share it.
  return (await cookies()).get('visitor')?.value || undefined;
}
