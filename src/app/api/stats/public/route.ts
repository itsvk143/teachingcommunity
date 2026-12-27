import { NextResponse } from 'next/server';
import { getPublicStats } from '@/lib/publicStats';

export const dynamic = 'force-dynamic';

export async function GET() {
  const stats = await getPublicStats();
  if (!stats.verified) {
    return NextResponse.json(stats, { status: 503 });
  }
  return NextResponse.json(stats, {
    headers: {
      'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
    },
  });
}
