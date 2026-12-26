'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  CreateRequestInputSchema,
  createRequest,
  type CreateRequestInput,
} from '@/lib/requests';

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

  try {
    createRequest(result.data);
  } catch (e: unknown) {
    return {
      values,
      error:
        'Failed to create request: ' +
        (e instanceof Error ? e.message : 'Unknown error'),
    };
  }

  redirect('/requests');
}
