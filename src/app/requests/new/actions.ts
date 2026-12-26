'use server';

import { createRequest, type WorkRequest } from '@/lib/requests';
import { redirect } from 'next/navigation';
import { z, ZodError } from 'zod';

export type ActionState = {
  error?: string;
  fieldErrors?: Partial<Record<keyof WorkRequest, string[]>>;
  /** What the person entered, so the form can keep it after an error. */
  values?: Record<'title' | 'details' | 'team' | 'priority', string>;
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

  try {
    createRequest({
      title: values.title,
      details: values.details,
      team: values.team || undefined,
      priority: (values.priority || undefined) as
        WorkRequest['priority'] | undefined,
    });
  } catch (e: unknown) {
    if (e instanceof ZodError) {
      return {
        values,
        fieldErrors: z.flattenError(e as ZodError<WorkRequest>).fieldErrors,
      };
    }
    return {
      values,
      error:
        'Failed to create request: ' +
        (e instanceof Error ? e.message : 'Unknown error'),
    };
  }

  redirect('/requests');
}
