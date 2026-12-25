import { z } from 'zod';
import { RequestSchema } from '@/lib/requests';

export const CreateRequestInputSchema = RequestSchema.omit({
  id: true,
  status: true,
}).partial({
  team: true,
  priority: true,
});

export type CreateRequestInput = z.infer<typeof CreateRequestInputSchema>;

export const RequestsResponseSchema = z.object({
  requests: z.array(RequestSchema),
});

export type RequestsResponse = z.infer<typeof RequestsResponseSchema>;

export const CreateRequestResponseSchema = z.object({
  request: RequestSchema,
});

export type CreateRequestResponse = z.infer<typeof CreateRequestResponseSchema>;

export const ErrorResponseSchema = z.object({
  error: z.string(),
  issues: z.array(z.any()).optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
