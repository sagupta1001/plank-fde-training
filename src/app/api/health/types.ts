import { z } from 'zod';

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  commit: z.string(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const HealthErrorResponseSchema = z.object({
  error: z.string(),
});

export type HealthErrorResponse = z.infer<typeof HealthErrorResponseSchema>;
