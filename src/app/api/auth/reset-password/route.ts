import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { hashOpaqueToken } from '@/lib/authTokens';

export async function POST(req: Request) {
  try {
    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`reset-pw:${clientIp}`, 15, 15 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body?.password === 'string' ? body.password : '';

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return NextResponse.json({ error: 'Invalid or expired reset token.' }, { status: 400 });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 8 and 128 characters.' },
        { status: 400 }
      );
    }

    await dbConnect();
    const tokenHash = hashOpaqueToken(rawToken);
    const now = new Date();

    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: now },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Reset link is invalid or has expired. Please request a new one.' },
        { status: 400 }
      );
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    if (user.emailVerified === false) {
      user.emailVerified = true;
      user.emailVerifiedAt = now;
      user.verificationTokenHash = null;
      user.verificationTokenExpiresAt = null;
    }
    await user.save();

    return NextResponse.json({
      message: 'Your password has been reset. You can now sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return NextResponse.json({ error: 'Failed to reset password.' }, { status: 500 });
  }
}
