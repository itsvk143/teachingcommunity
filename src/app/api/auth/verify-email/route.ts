import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import { getSessionUser, escapeRegex } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import {
  buildVerificationEmailContent,
  generateOpaqueToken,
  hashOpaqueToken,
} from '@/lib/authTokens';
import { sendTransactionalEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`verify-email:${clientIp}`, 20, 15 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return NextResponse.json({ error: 'Invalid verification token.' }, { status: 400 });
    }

    await dbConnect();
    const tokenHash = hashOpaqueToken(rawToken);
    const now = new Date();

    const user = await User.findOne({
      verificationTokenHash: tokenHash,
      verificationTokenExpiresAt: { $gt: now },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Verification link is invalid or has expired.' },
        { status: 400 }
      );
    }

    user.emailVerified = true;
    user.emailVerifiedAt = now;
    user.verificationTokenHash = null;
    user.verificationTokenExpiresAt = null;
    await user.save();

    return NextResponse.json({
      verified: true,
      message: 'Your email address has been verified!',
    });
  } catch (error) {
    console.error('Verify email error:', error);
    return NextResponse.json({ error: 'Failed to verify email address.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`verify-resend:${clientIp}`, 5, 15 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many verification email requests. Please wait before trying again.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const sessionUser = await getSessionUser();
    const body = await req.json().catch(() => ({}));
    const requestedEmail =
      sessionUser?.email?.trim().toLowerCase() ||
      (typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '');

    if (!requestedEmail) {
      return NextResponse.json({ error: 'Email address is required.' }, { status: 400 });
    }

    await dbConnect();
    let user = await User.findOne({ email: requestedEmail });
    if (!user) {
      user = await User.findOne({
        email: new RegExp(`^${escapeRegex(requestedEmail, 254)}$`, 'i'),
      });
    }

    if (user && user.emailVerified !== true && !user.isSuspended) {
      const { rawToken, tokenHash } = generateOpaqueToken();
      user.verificationTokenHash = tokenHash;
      user.verificationTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();

      const emailPayload = buildVerificationEmailContent(user.name || 'User', rawToken);
      await sendTransactionalEmail({
        to: user.email,
        ...emailPayload,
      });
    }

    return NextResponse.json({
      message: 'If your account requires verification, a new verification link has been sent.',
    });
  } catch (error) {
    console.error('Resend verification error:', error);
    return NextResponse.json({ error: 'Unable to send verification email.' }, { status: 500 });
  }
}
