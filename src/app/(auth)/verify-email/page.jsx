'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [status, setStatus] = useState(token ? 'verifying' : 'idle');
  const [message, setMessage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendFeedback, setResendFeedback] = useState('');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    async function verify() {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && data.verified) {
          setStatus('verified');
          setMessage(data.message || 'Your email address has been verified!');
        } else {
          setStatus('error');
          setMessage(data.error || 'Verification link is invalid or has expired.');
        }
      } catch {
        if (!cancelled) {
          setStatus('error');
          setMessage('Network error while verifying email.');
        }
      }
    }
    verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResendFeedback('');
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resendEmail }),
      });
      const data = await res.json().catch(() => ({}));
      setResendFeedback(
        data.message || data.error || 'If verification is needed, a new link has been sent.'
      );
    } catch {
      setResendFeedback('Unable to send verification link right now.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-gray-100">
        <h1 className="text-center text-2xl sm:text-3xl font-extrabold text-gray-900">
          Email Verification
        </h1>

        {status === 'verifying' && (
          <p className="text-center text-sm text-gray-600">Verifying your email address...</p>
        )}

        {status === 'verified' && (
          <div role="status" className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm text-center space-y-3">
            <p>{message}</p>
            <Link
              href="/dashboard"
              className="inline-block px-5 py-2 bg-green-700 text-white rounded-lg font-medium hover:bg-green-800"
            >
              Continue to Dashboard
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {message}
          </div>
        )}

        {(status === 'idle' || status === 'error') && (
          <form onSubmit={handleResend} className="space-y-4 pt-2 border-t border-gray-100">
            <p className="text-sm text-gray-600">
              Need a fresh verification link? Enter your account email below.
            </p>
            <input
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2.5 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
            >
              Send Verification Link
            </button>
            {resendFeedback && (
              <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-200">
                {resendFeedback}
              </p>
            )}
          </form>
        )}

        <div className="text-center text-sm">
          <Link href="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="animate-pulse w-full max-w-md h-64 bg-white rounded-2xl border border-gray-100" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
