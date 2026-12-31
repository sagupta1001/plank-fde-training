import { createTextStreamResponse, streamText, toTextStream } from 'ai';
import { NextResponse } from 'next/server';
import type { ZodIssue } from 'zod';
import { chatModel } from '@/lib/chat';
import { pageInstructions } from '@/lib/page-instructions';
import { allowMessage } from '@/lib/rate-limit';
import { requestSummary, type RequestSummary } from '@/lib/requests';
import { LIMIT_ERROR } from '../chat/types';
import { ErrorResponseSchema, GenerateRequestSchema } from './types';

/** Caps the page, thinking included. */
const MAX_OUTPUT_TOKENS = 16_000;

/** Caps the page on screen, because an edit pays for all of it again. */
const MAX_BODY_CHARACTERS = 200_000;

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
    return jsonError('This page is too large to edit. Start a new one.', 413);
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

  const result = streamText({
    model: chatModel(),
    // useUIStream sends an empty spec when there is no page yet.
    instructions: pageInstructions(
      summary,
      currentSpec?.root ? currentSpec : undefined
    ),
    prompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // Otherwise OpenAI keeps the response for later retrieval.
    providerOptions: { openai: { store: false } },
    abortSignal: req.signal,
  });

  // A text stream has no error events. The SDK logs a failure, and the browser
  // sees a reply without a root.
  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
