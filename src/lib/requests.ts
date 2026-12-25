import { z } from 'zod';

export const RequestSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1),
  details: z.string().trim().min(1),
  team: z.string().default('General'),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  status: z.enum(['Open', 'In Progress', 'Done']).default('Open'),
  createdAt: z.string().default(() => new Date().toISOString()),
});

export type WorkRequest = z.infer<typeof RequestSchema>;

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
