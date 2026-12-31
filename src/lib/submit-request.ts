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

const failed = (message: string): Submission => ({ status: 'failed', message });

/** Files a request with the values of a generated form. It never throws. */
export async function submitRequest(
  values: Record<string, unknown> = {}
): Promise<Submission> {
  // A field that was left empty is missing or null. The defaults apply to it.
  const filled = Object.entries(values).filter(
    ([, value]) => value != null && value !== ''
  );
  const input = CreateRequestInputSchema.safeParse({
    title: '',
    details: '',
    ...Object.fromEntries(filled),
  });
  if (!input.success) {
    return failed(input.error.issues.map(({ message }) => message).join('. '));
  }

  try {
    const response = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input.data),
    });
    const body: unknown = await response.json();
    if (!response.ok) return failed(ErrorResponseSchema.parse(body).error);
    const { id, title } = CreateRequestResponseSchema.parse(body).request;
    return { status: 'filed', id, title };
  } catch (error) {
    console.error('Could not file the request:', error);
    return failed('The request could not be filed. Please try again.');
  }
}
