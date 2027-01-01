import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  getToolName,
  isStepCount,
  isToolUIPart,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { after, NextResponse } from 'next/server';
import type { ZodIssue } from 'zod';
import { chatModel, chatTools } from '@/lib/chat';
import { settle } from '@/lib/chat-history';
import { compact, summaryNote, withoutReasoning } from '@/lib/context';
import { createLinks } from '@/lib/links';
import {
  extractMemories,
  listMemories,
  memoryNote,
  remember,
  type Memory,
} from '@/lib/memory';
import { MAX_ROUNDS } from '@/lib/providers';
import { allowMessage } from '@/lib/rate-limit';
import { SYSTEM_PROMPT } from '@/lib/system-prompt';
import { createTools } from '@/lib/tools';
import { visitorId } from '@/lib/visitor';
import {
  ChatRequestSchema,
  ErrorResponseSchema,
  LIMIT_ERROR,
  TOO_LONG_ERROR,
} from './types';

/** Caps one step's output, thinking included. The terminal uses the same. */
const MAX_OUTPUT_TOKENS = 16_000;

/** Caps the history, because every round pays for all of it again. */
const MAX_BODY_CHARACTERS = 500_000;

function jsonError(error: string, status: number, issues?: ZodIssue[]) {
  return NextResponse.json(ErrorResponseSchema.parse({ error, issues }), {
    status,
  });
}

/** What a message says, without its tool calls and reasoning. */
function textOf(message?: UIMessage): string {
  const parts = message?.parts ?? [];
  return parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('\n')
    .trim();
}

export async function POST(req: Request) {
  const startedAt = new Date();
  const contentType = req.headers.get('content-type');
  if (contentType?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return jsonError('Unsupported Media Type: expected application/json', 415);
  }

  const text = await req.text();
  if (text.length > MAX_BODY_CHARACTERS) return jsonError(TOO_LONG_ERROR, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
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
    messages: settle(envelope.data.messages),
    tools,
  });
  if (!messages.success) {
    return jsonError(`Invalid messages: ${messages.error.message}`, 400);
  }

  // Vercel sets this header itself, so a visitor cannot choose the address.
  const address = req.headers.get('x-forwarded-for')?.split(',')[0].trim();
  // Without an ID there is no memory: a shared one would mix strangers' facts.
  const visitor = await visitorId();
  let known: Memory[];
  try {
    if (!(await allowMessage(address || 'unknown'))) {
      return jsonError(LIMIT_ERROR, 429);
    }
    known = visitor ? await listMemories(visitor) : [];
  } catch (error) {
    // Without the count, nothing would limit the cost.
    console.error('Could not prepare a chat reply:', error);
    return jsonError('Database unreachable', 503);
  }

  // read_url may open only the addresses that the user sent, or a search found.
  // A forged search result gains nothing, since its sender could type the link.
  for (const { role, parts } of messages.data) {
    for (const part of parts) {
      if (role === 'user' && part.type === 'text') links.trust(part.text);
      if (
        isToolUIPart(part) &&
        getToolName(part) === 'web_search' &&
        typeof part.output === 'string'
      ) {
        links.trust(part.output);
      }
    }
  }

  const { kept, summary } = await compact(
    chatModel('small'),
    withoutReasoning(messages.data),
    { signal: req.signal }
  );

  const result = streamText({
    model: chatModel(),
    instructions: [SYSTEM_PROMPT, memoryNote(known), summaryNote(summary)]
      .filter(Boolean)
      .join('\n\n'),
    messages: await convertToModelMessages(kept, { tools }),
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

  const question = textOf(
    messages.data.findLast(({ role }) => role === 'user')
  );

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      tools,
      // Lets the chat say when a limit or a refusal ended the reply.
      messageMetadata: ({ part }) =>
        part.type === 'finish'
          ? { finishReason: part.finishReason }
          : undefined,
      onEnd: ({ responseMessage, outcome }) => {
        if (!visitor || !question || outcome.status !== 'completed') return;
        const exchange = { user: question, assistant: textOf(responseMessage) };
        // Once the reply is out, so that the visitor does not wait for it.
        after(async () => {
          try {
            const model = chatModel('small');
            const memories = await extractMemories(model, exchange, known);
            await remember(visitor, memories, startedAt);
          } catch (error) {
            // The reply already went out, so a lost memory affects nothing else.
            console.error('Could not store memories:', error);
          }
        });
      },
    }),
  });
}
