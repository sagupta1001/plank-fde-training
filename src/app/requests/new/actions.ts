'use server';

import { createRequest, type WorkRequest } from '@/lib/requests';
import { redirect } from 'next/navigation';
import { z, ZodError } from 'zod';

export type ActionState = {
  error?: string;
  fieldErrors?: Partial<Record<keyof WorkRequest, string[]>>;
} | null;

export async function submitRequest(
  prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const title = formData.get('title') as string;
  const details = formData.get('details') as string;
  const team = (formData.get('team') as string) || undefined;
  const priority = (formData.get('priority') as string) || undefined;

  try {
    createRequest({
      title,
      details,
      team,
      priority: priority as 'Low' | 'Medium' | 'High' | undefined,
    });
  } catch (e: unknown) {
    if (e instanceof ZodError) {
      return {
        fieldErrors: z.flattenError(e as ZodError<WorkRequest>).fieldErrors,
      };
    }
    return {
      error:
        'Failed to create request: ' +
        (e instanceof Error ? e.message : 'Unknown error'),
    };
  }

  redirect('/requests');
}
