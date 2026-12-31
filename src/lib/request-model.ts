import { z } from 'zod';

// Client Components import this module, so keep database code out of it.
// Queries belong in ./requests.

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
})
  .extend({
    // Both are sent to the model with every generated page. Only new requests
    // are limited, so that longer ones from before can still be read.
    title: RequestSchema.shape.title.max(200, 'Title is too long'),
    team: RequestSchema.shape.team
      .unwrap()
      .max(100, 'Team is too long')
      .default('General'),
  })
  .partial({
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
