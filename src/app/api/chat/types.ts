import { z } from 'zod';

export { ErrorResponseSchema } from '../requests/types';

/** The envelope only. The AI SDK checks the rest of each message. */
export const ChatRequestSchema = z.object({
  id: z.string().min(1),
  messages: z
    .array(
      // A system message from the browser could replace WorkBot's own rules.
      z.looseObject({ role: z.enum(['user', 'assistant']) })
    )
    .min(1),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
