import { z } from 'zod';

export { ErrorResponseSchema } from '../requests/types';

/** Errors that the user can act on, so the chat shows them as they are. */
export const LIMIT_ERROR =
  'WorkBot has answered as many messages as it can for now. Try again later.';
export const TOO_LONG_ERROR =
  'This conversation is too long to continue. Start a new chat.';

/** Files are left out, because the AI SDK would download their addresses. */
const PART_TYPES =
  /^(text|reasoning|custom|step-start|source-url|source-document|dynamic-tool|tool-.+)$/;

/** The envelope only. The AI SDK checks the rest of each message. */
export const ChatRequestSchema = z.object({
  id: z.string().min(1),
  messages: z
    .array(
      z.looseObject({
        // A system message from the browser could replace WorkBot's own rules.
        role: z.enum(['user', 'assistant']),
        parts: z
          .array(z.looseObject({ type: z.string().regex(PART_TYPES) }))
          .optional(),
      })
    )
    .min(1),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
