'use server';

import { refresh } from 'next/cache';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import {
  STATUSES,
  updateRequestStatus,
  type WorkRequest,
} from '@/lib/requests';

const ChangeStatusSchema = z.object({
  id: z.string(),
  status: z.enum(STATUSES),
});

/** Bound arguments come from the browser, so they are checked like form data. */
export async function setStatus(
  id: WorkRequest['id'],
  status: WorkRequest['status']
): Promise<void> {
  const change = ChangeStatusSchema.parse({ id, status });

  if (!updateRequestStatus(change.id, change.status)) notFound();

  refresh();
}
