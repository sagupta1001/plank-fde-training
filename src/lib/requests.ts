import { z } from 'zod';

export const TEAMS = ['operations', 'finance', 'support'] as const;

export const RequestSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, 'Title is required'),
  details: z.string().trim().min(1, 'Details are required'),
  team: z.string().default('General'),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  status: z.enum(['Open', 'In Progress', 'Done']).default('Open'),
  createdAt: z.string().default(() => new Date().toISOString()),
});

export type WorkRequest = z.infer<typeof RequestSchema>;

/** Display names for the stored priorities. The API keeps the stored values. */
export const PRIORITY_LABELS: Record<WorkRequest['priority'], string> = {
  Low: 'Low',
  Medium: 'Normal',
  High: 'High',
};

// Type-safe global storage
declare global {
  var __requests__: WorkRequest[] | undefined;
}

const GLOBAL_REQUESTS_KEY = '__requests__';

function getRequests(): WorkRequest[] {
  if (!globalThis[GLOBAL_REQUESTS_KEY]) {
    globalThis[GLOBAL_REQUESTS_KEY] = [];
  }
  return globalThis[GLOBAL_REQUESTS_KEY]!;
}

export function createRequest(
  data: Partial<Omit<WorkRequest, 'id' | 'status'>> &
    Partial<Pick<WorkRequest, 'team' | 'priority'>>,
  status: WorkRequest['status'] = 'Open'
): WorkRequest {
  const request = RequestSchema.parse({
    ...data,
    id: crypto.randomUUID(),
    status,
  });
  getRequests().push(request);
  return Object.freeze(request);
}

export function listRequests(): WorkRequest[] {
  return getRequests().map((r) => Object.freeze({ ...r }));
}

export function listNewestRequests(): WorkRequest[] {
  // Reversing first keeps later insertions ahead when timestamps are equal.
  return listRequests()
    .reverse()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
