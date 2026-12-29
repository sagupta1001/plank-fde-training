'use server';

import { refresh } from 'next/cache';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { track } from '@/lib/analytics';
import { STATUSES, type WorkRequest } from '@/lib/request-model';
import { updateRequest } from '@/lib/requests';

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

  const updated = await updateRequest(change.id, { status: change.status });
  if (!updated) notFound();

  await track('request_status_changed', {
    requestId: updated.id,
    team: updated.team,
    status: updated.status,
  });
  refresh();
}
