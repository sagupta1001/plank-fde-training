'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { track } from '@/lib/analytics';
import {
  CreateRequestInputSchema,
  type CreateRequestInput,
  type WorkRequest,
} from '@/lib/request-model';
import { createRequest } from '@/lib/requests';

export type ActionState = {
  /** A failure that isn't tied to one field. */
  error?: string;
  errors?: Partial<Record<keyof CreateRequestInput, string[]>>;
  /** What the person entered, so the form can keep it after an error. */
  values: Record<keyof CreateRequestInput, string>;
} | null;

export async function submitRequest(
  prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const read = (name: string) => String(formData.get(name) ?? '');
  const values = {
    title: read('title'),
    details: read('details'),
    team: read('team'),
    priority: read('priority'),
  };

  const result = CreateRequestInputSchema.safeParse(values);
  if (!result.success) {
    return { values, errors: z.flattenError(result.error).fieldErrors };
  }

  let request: WorkRequest;
  try {
    request = await createRequest(result.data);
  } catch (e: unknown) {
    // Database errors can name hosts and tables, so they stay in the server log.
    console.error('Failed to create request', e);
    return { values, error: 'Failed to create request. Please try again.' };
  }

  await track('request_submitted', {
    requestId: request.id,
    team: request.team,
  });
  redirect('/requests');
}
