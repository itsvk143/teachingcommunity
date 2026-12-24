import { NextResponse } from 'next/server';

export async function POST() {
  // Deprecated legacy cookie login removed to prevent competing authentication
  // and forgeable static cookie bypasses. Admins authenticate via NextAuth.
  return NextResponse.json(
    { error: 'Deprecated endpoint. Please sign in through NextAuth at /admin/login.' },
    { status: 410 }
  );
}
