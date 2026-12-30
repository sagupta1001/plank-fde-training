import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from 'ai';
import { NextResponse } from 'next/server';
import type { ZodIssue } from 'zod';
import { chatModel, chatTools } from '@/lib/chat';
import { createLinks } from '@/lib/links';
import { MAX_ROUNDS } from '@/lib/providers';
import { SYSTEM_PROMPT } from '@/lib/system-prompt';
import { createTools } from '@/lib/tools';
import { ChatRequestSchema, ErrorResponseSchema } from './types';

/** Caps one step's output, thinking included. The terminal uses the same. */
const MAX_OUTPUT_TOKENS = 16_000;

function jsonError(error: string, status: number, issues?: ZodIssue[]) {
  return NextResponse.json(ErrorResponseSchema.parse({ error, issues }), {
    status,
  });
}

export async function POST(req: Request) {
  const contentType = req.headers.get('content-type');
  if (contentType?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return jsonError('Unsupported Media Type: expected application/json', 415);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const envelope = ChatRequestSchema.safeParse(body);
  if (!envelope.success) {
    return jsonError('Invalid chat request', 400, envelope.error.issues);
  }

  const links = createLinks();
  const tools = chatTools(createTools({ links }));
  const messages = await safeValidateUIMessages({
    messages: envelope.data.messages,
    tools,
  });
  if (!messages.success) {
    return jsonError(`Invalid messages: ${messages.error.message}`, 400);
  }

  // read_url may open only the addresses that the user sent, or a search found.
  for (const { role, parts } of messages.data) {
    if (role !== 'user') continue;
    for (const part of parts) if (part.type === 'text') links.trust(part.text);
  }

  const result = streamText({
    model: chatModel(),
    instructions: SYSTEM_PROMPT,
    // A reply that the user stopped can hold a call that never got a result.
    messages: await convertToModelMessages(messages.data, {
      tools,
      ignoreIncompleteToolCalls: true,
    }),
    tools,
    stopWhen: isStepCount(MAX_ROUNDS),
    // As in the terminal, the last round must be an answer.
    prepareStep: ({ stepNumber }) =>
      stepNumber === MAX_ROUNDS - 1 ? { toolChoice: 'none' } : undefined,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // Otherwise OpenAI keeps the response for later retrieval.
    providerOptions: { openai: { store: false } },
    abortSignal: req.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream, tools }),
  });
}
