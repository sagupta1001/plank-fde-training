'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { forget, forgetAll } from '@/lib/memory';
import { visitorId } from '@/lib/visitor';

/**
 * Forgets one of the visitor's own memories. The ID comes from the browser, so
 * it is checked like form data. An ID of someone else's memory does nothing.
 */
export async function forgetMemory(id: string): Promise<void> {
  const memory = z.uuid().parse(id);
  const visitor = await visitorId();
  if (!visitor) return;
  await forget(visitor, memory);
  refresh();
}

/** Forgets everything about the visitor. */
export async function forgetEverything(): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;
  await forgetAll(visitor);
  refresh();
}
