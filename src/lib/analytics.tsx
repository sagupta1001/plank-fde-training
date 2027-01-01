import { createHash } from 'node:crypto';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { after, connection } from 'next/server';
import { Suspense } from 'react';
import { env } from './env';
import { visitorId } from './visitor';

const DEFAULT_HOST = 'https://us.i.posthog.com';
const TIMEOUT_MS = 10_000;

// Node gives each address of a host 250 ms to connect before it tries the next.
// PostHog has many, and from another continent each one needs longer than that,
// so a new connection took about five seconds. fetch has no option of its own
// for this, so it applies to every connection the server opens.
setDefaultAutoSelectFamilyAttemptTimeout(1_000);

/** The steps of the intake funnel. */
export type AnalyticsEvent =
  | 'request_form_viewed'
  | 'request_submitted'
  | 'request_list_viewed'
  | 'request_viewed'
  | 'request_status_changed';

/**
 * Names records, such as requestId. Never include what a person typed. A
 * property that is undefined is not sent.
 */
export type AnalyticsProperties = Record<string, string | undefined>;

/**
 * The cookie opens the visitor's memories, so PostHog gets only a hash of it.
 * The ID is random, which makes the hash impossible to reverse.
 */
function analyticsId(visitor: string): string {
  return createHash('sha256').update(visitor).digest('hex');
}

async function send(
  apiKey: string,
  visitor: string,
  event: AnalyticsEvent,
  properties: AnalyticsProperties,
  timestamp: string
): Promise<void> {
  try {
    const host = env.POSTHOG_HOST || DEFAULT_HOST;
    const response = await fetch(new URL('/i/v0/e/', host), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        event,
        distinct_id: analyticsId(visitor),
        timestamp,
        properties: {
          ...properties,
          // Keeps events anonymous: no person profile, and no location, which
          // would be the server's and not the visitor's.
          $process_person_profile: false,
          $geoip_disable: true,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
  } catch (error) {
    // Losing an event must never affect the visitor.
    console.error(`Failed to track ${event}`, error);
  }
}

/**
 * Sends an event to PostHog once the response is finished. Does nothing without
 * a POSTHOG_KEY. A component that calls this needs a Suspense boundary.
 */
export async function track(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {}
): Promise<void> {
  // Waits for a real visit. Prerenders and prefetches are not page views.
  await connection();

  // Read before after(), where a Server Component can't read cookies, and
  // before the key is checked, so that a build without a key doesn't prerender
  // the page as one that never tracks.
  const visitor = await visitorId();
  const apiKey = env.POSTHOG_KEY;
  if (!apiKey || !visitor) return;

  // Taken now, not when sending: after a submit, the list page's event can be
  // sent first, which would put the steps of the funnel in the wrong order.
  const timestamp = new Date().toISOString();
  after(() => send(apiKey, visitor, event, properties, timestamp));
}

interface TrackProps {
  event: AnalyticsEvent;
  properties?: AnalyticsProperties;
}

async function TrackEvent({ event, properties }: TrackProps) {
  await track(event, properties);
  return null;
}

/** Tracks a page view. The rest of the page can still be prerendered. */
export function Track(props: TrackProps) {
  return (
    <Suspense fallback={null}>
      <TrackEvent {...props} />
    </Suspense>
  );
}
