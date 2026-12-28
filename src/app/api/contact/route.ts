import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import ContactMessage from '@/model/ContactMessage';
import { getClientIp } from '@/lib/privacy';
import { checkSharedRateLimitWithMeta } from '@/lib/rateLimit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`contact-post:${clientIp}`, 5, 10 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many contact submissions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 200)
        : 'General Inquiry';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: 'Please enter a valid name (2-100 characters).' },
        { status: 400 }
      );
    }

    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (message.length < 10 || message.length > 3000) {
      return NextResponse.json(
        { error: 'Please enter a message between 10 and 3000 characters.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const saved = await ContactMessage.create({
      name,
      email,
      subject,
      message,
    });

    return NextResponse.json(
      {
        message: 'Thank you. Your inquiry has been recorded and our team will respond shortly.',
        id: String(saved._id),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Contact submission failed:', err);
    return NextResponse.json(
      { error: 'Unable to submit your message right now. Please try again or email us directly.' },
      { status: 500 }
    );
  }
}
