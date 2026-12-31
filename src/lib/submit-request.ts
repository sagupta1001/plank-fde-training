import {
  CreateRequestResponseSchema,
  ErrorResponseSchema,
} from '@/app/api/requests/types';
import { CreateRequestInputSchema } from './request-model';

/** Where a generated form is with filing its request. */
export type Submission =
  | { status: 'sending' }
  | { status: 'filed'; id: string; title: string }
  | { status: 'failed'; message: string };

const TIMEOUT_MS = 20_000;

const failed = (message: string): Submission => ({ status: 'failed', message });

/** The value as text, or nothing for a field that was left empty. */
function toText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Files a request with the values of a generated form. Any value that is not a
 * field of a request becomes a line of its details. It never throws.
 */
export async function submitRequest(
  values: Record<string, unknown> = {}
): Promise<Submission> {
  const { title, details, team, priority, ...extra } = values;
  const lines = Object.entries(extra)
    .map(([label, value]) => [label, toText(value)])
    .filter(([, text]) => text)
    .map(([label, text]) => `${label}: ${text}`);

  const input = CreateRequestInputSchema.safeParse({
    title: toText(title),
    details: [toText(details), ...lines].filter(Boolean).join('\n'),
    // Without a value, the defaults apply.
    team: toText(team) || undefined,
    priority: toText(priority) || undefined,
  });
  if (!input.success) {
    return failed(input.error.issues.map(({ message }) => message).join('. '));
  }

  try {
    const response = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input.data),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (!response.ok) return failed(ErrorResponseSchema.parse(body).error);
    const { id, title } = CreateRequestResponseSchema.parse(body).request;
    return { status: 'filed', id, title };
  } catch (error) {
    console.error('Could not file the request:', error);
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      return failed(
        'No answer came back, so the request may have been filed. Check the list of requests before you try again.'
      );
    }
    return failed('The request could not be filed. Please try again.');
  }
}
