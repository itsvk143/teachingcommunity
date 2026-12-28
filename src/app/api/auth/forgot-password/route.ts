import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import { escapeRegex } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { buildPasswordResetEmailContent, generateOpaqueToken } from '@/lib/authTokens';
import { sendTransactionalEmail } from '@/lib/email';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const clientIp = getRequestClientIp(req);
    const ipLimit = await checkSharedRateLimitWithMeta(`forgot-pw:ip:${clientIp}`, 10, 15 * 60_000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many password reset requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const normalizedEmail =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!normalizedEmail || normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const emailLimit = await checkSharedRateLimitWithMeta(
      `forgot-pw:email:${normalizedEmail}`,
      5,
      15 * 60_000
    );
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many reset requests for this email. Please wait before trying again.' },
        { status: 429, headers: { 'Retry-After': String(emailLimit.retryAfterSeconds) } }
      );
    }

    await dbConnect();
    let user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      user = await User.findOne({
        email: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i'),
      });
    }

    if (user && !user.isSuspended) {
      const { rawToken, tokenHash } = generateOpaqueToken();
      user.resetPasswordTokenHash = tokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await user.save();

      const mail = buildPasswordResetEmailContent(user.name || 'User', rawToken);
      await sendTransactionalEmail({
        to: user.email,
        ...mail,
      });
    }

    // Generic response to prevent account email enumeration
    return NextResponse.json({
      message:
        'If an account exists for that email address, we have sent password reset instructions.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return NextResponse.json(
      { error: 'Unable to process password reset request right now.' },
      { status: 500 }
    );
  }
}
