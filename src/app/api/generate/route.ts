import type { Spec } from '@json-render/core';
import {
  createTextStreamResponse,
  streamText,
  type TextStreamPart,
  type ToolSet,
} from 'ai';
import { NextResponse } from 'next/server';
import type { ZodIssue } from 'zod';
import { chatModel } from '@/lib/chat';
import { pageInstructions } from '@/lib/page-instructions';
import { createPatchFixer } from '@/lib/patch-lines';
import { allowMessage } from '@/lib/rate-limit';
import { requestSummary, type RequestSummary } from '@/lib/requests';
import { LIMIT_ERROR } from '../chat/types';
import { ErrorResponseSchema, GenerateRequestSchema } from './types';

/** Caps the page, thinking included. */
const MAX_OUTPUT_TOKENS = 16_000;

/** Caps the page on screen, because an edit pays for all of it again. */
const MAX_PAGE_CHARACTERS = 200_000;

/** useUIStream sends the page twice, and the second copy is ignored. */
const MAX_BODY_CHARACTERS = 2 * MAX_PAGE_CHARACTERS + 10_000;

const TOO_LARGE_ERROR = 'This page is too large to edit. Start a new one.';

/** Ends a stalled reply, which would leave the page waiting. */
const TIMEOUT = { totalMs: 180_000, firstChunkMs: 60_000, chunkMs: 30_000 };

/**
 * The last line of a page that is complete. A text stream cannot carry an
 * error, so a reply that was cut off is one without this line. useUIStream
 * reads it as its usage.
 */
const END_LINE = '{"__meta":"usage"}\n';

/**
 * Passes on the model's patches, a whole line at a time, and marks the end when
 * nothing was cut off.
 */
function toPatchLines(currentSpec?: Spec) {
  const fix = createPatchFixer(currentSpec);
  let rest = '';
  return new TransformStream<TextStreamPart<ToolSet>, string>({
    transform(part, controller) {
      if (part.type === 'text-delta') {
        const lines = (rest + part.text).split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines) controller.enqueue(`${fix(line)}\n`);
      }
      if (part.type === 'finish' && part.finishReason === 'stop') {
        if (rest) controller.enqueue(`${fix(rest)}\n`);
        controller.enqueue(END_LINE);
      }
    },
  });
}

function jsonError(error: string, status: number, issues?: ZodIssue[]) {
  return NextResponse.json(ErrorResponseSchema.parse({ error, issues }), {
    status,
  });
}

/** Streams a page as JSON patches, one on each line. */
export async function POST(req: Request) {
  const contentType = req.headers.get('content-type');
  if (contentType?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return jsonError('Unsupported Media Type: expected application/json', 415);
  }

  const text = await req.text();
  if (text.length > MAX_BODY_CHARACTERS) {
    return jsonError(TOO_LARGE_ERROR, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const input = GenerateRequestSchema.safeParse(body);
  if (!input.success) {
    return jsonError('Invalid page request', 400, input.error.issues);
  }
  const { prompt, currentSpec } = input.data;
  if (JSON.stringify(currentSpec ?? null).length > MAX_PAGE_CHARACTERS) {
    return jsonError(TOO_LARGE_ERROR, 413);
  }

  // Vercel sets this header itself, so a visitor cannot choose the address.
  const address = req.headers.get('x-forwarded-for')?.split(',')[0].trim();
  let summary: RequestSummary;
  try {
    // Pages and chat messages share one limit, because both cost money.
    if (!(await allowMessage(address || 'unknown'))) {
      return jsonError(LIMIT_ERROR, 429);
    }
    summary = await requestSummary();
  } catch (error) {
    console.error('Could not prepare a page:', error);
    return jsonError('Database unreachable', 503);
  }

  // useUIStream sends an empty spec when there is no page yet.
  const page = currentSpec?.root ? currentSpec : undefined;
  const result = streamText({
    model: chatModel(),
    instructions: pageInstructions(summary, page),
    prompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // Otherwise OpenAI keeps the response for later retrieval.
    providerOptions: { openai: { store: false } },
    abortSignal: req.signal,
    timeout: TIMEOUT,
  });

  // The SDK logs a failure. The browser sees a reply without its last line.
  return createTextStreamResponse({
    stream: result.stream.pipeThrough(toPatchLines(page)),
  });
}
