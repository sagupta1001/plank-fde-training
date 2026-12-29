import { NextResponse, connection } from 'next/server';
import { config } from '@/lib/config';
import { isDatabaseReachable } from '@/lib/health';
import { HealthErrorResponseSchema, HealthResponseSchema } from './types';

export async function GET() {
  await connection();

  if (!(await isDatabaseReachable())) {
    return NextResponse.json(
      HealthErrorResponseSchema.parse({ error: 'Database unreachable' }),
      { status: 503 }
    );
  }

  return NextResponse.json(
    HealthResponseSchema.parse({ status: 'ok', commit: config.commit })
  );
}
