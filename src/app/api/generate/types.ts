import { z } from 'zod';

export { ErrorResponseSchema } from '../requests/types';

/**
 * json-render's spec, checked only for its shape. The model wrote the page, so
 * a mistake in one element must not stop the user from asking for a fix.
 */
const SpecSchema = z.object({
  root: z.string(),
  elements: z.record(
    z.string(),
    z.looseObject({
      type: z.string(),
      props: z.record(z.string(), z.unknown()).default({}),
    })
  ),
  state: z.record(z.string(), z.unknown()).optional(),
});

export const GenerateRequestSchema = z.object({
  prompt: z.string().trim().min(1, 'Describe the page').max(2_000),
  /** The page on screen, to edit it. An empty one means a new page. */
  currentSpec: SpecSchema.optional(),
});

export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;
