import crypto from 'node:crypto';
import { getSiteUrl } from '@/lib/siteUrl';
import { escapeHtml } from '@/lib/security';

export function generateOpaqueToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return {
    rawToken,
    tokenHash: hashOpaqueToken(rawToken),
  };
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

export function buildVerificationEmailContent(name: string, rawToken: string) {
  const siteUrl = getSiteUrl();
  const verifyUrl = `${siteUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(verifyUrl);

  return {
    subject: 'Verify your TeachingCommunity email address',
    text: `Hi ${name || 'there'},\n\nVerify your TeachingCommunity account by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours. If you did not create this account, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #1f2937; max-width: 560px;">
        <h2 style="color: #2563eb; margin-bottom: 12px;">Verify Your Email Address</h2>
        <p>Hi ${safeName},</p>
        <p>Welcome to TeachingCommunity! Please confirm your email address using the button below:</p>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
            Verify Email
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280;">This link expires in 24 hours. If the button does not work, copy this link into your browser:</p>
        <p style="font-size: 12px; color: #4b5563; word-break: break-all;">${safeUrl}</p>
      </div>
    `,
  };
}

export function buildPasswordResetEmailContent(name: string, rawToken: string) {
  const siteUrl = getSiteUrl();
  const resetUrl = `${siteUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);

  return {
    subject: 'Reset your TeachingCommunity password',
    text: `Hi ${name || 'there'},\n\nReset your TeachingCommunity password using this link:\n${resetUrl}\n\nThis link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #1f2937; max-width: 560px;">
        <h2 style="color: #1d4ed8; margin-bottom: 12px;">Password Reset Request</h2>
        <p>Hi ${safeName},</p>
        <p>We received a request to reset your TeachingCommunity account password. Click below to choose a new password:</p>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="background-color: #1d4ed8; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280;">This link expires in 1 hour. If you did not request this, no changes were made to your account.</p>
        <p style="font-size: 12px; color: #4b5563; word-break: break-all;">${safeUrl}</p>
      </div>
    `,
  };
}
