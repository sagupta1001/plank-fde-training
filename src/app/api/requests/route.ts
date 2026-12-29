import { NextResponse } from 'next/server';
import { CreateRequestInputSchema } from '@/lib/request-model';
import { createRequest, listRequests } from '@/lib/requests';
import {
  RequestsResponseSchema,
  CreateRequestResponseSchema,
  ErrorResponseSchema,
  type CreateRequestResponse,
} from './types';
import type { ZodIssue } from 'zod';

// Helper to create consistent error responses
function jsonError(error: string, status: number, issues?: ZodIssue[]) {
  const payload = { error, issues };
  return NextResponse.json(ErrorResponseSchema.parse(payload), { status });
}

export async function GET() {
  const requests = await listRequests();
  const validation = RequestsResponseSchema.safeParse({ requests });

  if (!validation.success) {
    return jsonError('Failed to fetch requests', 500);
  }

  return NextResponse.json(validation.data);
}

export async function POST(req: Request) {
  // Validate Content-Type
  const contentType = req.headers.get('content-type');
  if (
    !contentType ||
    !contentType.split(';')[0].trim().toLowerCase().includes('application/json')
  ) {
    return jsonError('Unsupported Media Type: expected application/json', 415);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const result = CreateRequestInputSchema.safeParse(body);

  if (!result.success) {
    return jsonError('Invalid request data', 400, result.error.issues);
  }

  const newRequest = await createRequest({
    title: result.data.title,
    details: result.data.details,
    team: result.data.team,
    priority: result.data.priority,
  });

  const response: CreateRequestResponse = {
    request: newRequest,
  };

  const responseValidation = CreateRequestResponseSchema.safeParse(response);

  if (!responseValidation.success) {
    return jsonError('Failed to create request', 500);
  }

  // Return 201 Created
  return NextResponse.json(responseValidation.data, { status: 201 });
}
