import { io } from 'next/cache';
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

/** Every status a request can have, in workflow order. */
export const STATUSES = RequestSchema.shape.status.unwrap().options;

/** The fields a person can submit, through the form or the API. */
export const CreateRequestInputSchema = RequestSchema.omit({
  id: true,
  status: true,
  createdAt: true,
}).partial({
  team: true,
  priority: true,
});

export type CreateRequestInput = z.infer<typeof CreateRequestInputSchema>;

/** Reads the list filters from a URL query. Values it doesn't know are ignored. */
export const RequestFiltersSchema = z.object({
  team: z.enum(TEAMS).optional().catch(undefined),
  status: z.enum(STATUSES).optional().catch(undefined),
});

export type RequestFilters = Partial<z.infer<typeof RequestFiltersSchema>>;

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

export async function listRequests(): Promise<WorkRequest[]> {
  // Keeps the list out of the prerendered page, so it is read on each request.
  await io();
  return getRequests().map((r) => Object.freeze({ ...r }));
}

export async function getRequest(id: string): Promise<WorkRequest | undefined> {
  const requests = await listRequests();
  return requests.find((request) => request.id === id);
}

/** Returns the updated request, or undefined when the ID is unknown. */
export function updateRequestStatus(
  id: string,
  status: WorkRequest['status']
): WorkRequest | undefined {
  const requests = getRequests();
  const index = requests.findIndex((r) => r.id === id);
  if (index === -1) return undefined;

  // Stored requests are frozen, so replace the entry instead of changing it.
  const updated = Object.freeze({ ...requests[index], status });
  requests[index] = updated;
  return updated;
}

export async function listNewestRequests({
  team,
  status,
}: RequestFilters = {}): Promise<WorkRequest[]> {
  // Reversing first keeps later insertions ahead when timestamps are equal.
  const requests = await listRequests();
  return requests
    .filter(
      (r) => (!team || r.team === team) && (!status || r.status === status)
    )
    .reverse()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
