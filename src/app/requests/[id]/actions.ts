'use server';

import { refresh } from 'next/cache';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { STATUSES, updateRequestStatus } from '@/lib/requests';

const ChangeStatusSchema = z.object({
  id: z.string(),
  status: z.enum(STATUSES),
});

export async function changeRequestStatus(formData: FormData): Promise<void> {
  const { id, status } = ChangeStatusSchema.parse({
    id: formData.get('id'),
    status: formData.get('status'),
  });

  if (!updateRequestStatus(id, status)) notFound();

  refresh();
}
