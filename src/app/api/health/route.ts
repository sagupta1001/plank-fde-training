import { NextResponse, connection } from 'next/server';
import { config } from '@/lib/config';

export async function GET() {
  await connection();
  return NextResponse.json({
    status: 'ok',
    commit: config.commit,
  });
}
