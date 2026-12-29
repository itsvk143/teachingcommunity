import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import HomeTuition from '@/model/HomeTuition';
import Application from '@/model/Application';
import { requireAuth } from '@/lib/security';
import { checkSharedRateLimitWithMeta } from '@/lib/rateLimit';

export async function GET() {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    await dbConnect();
    const dbUser = (await User.findById(user.id)
      .select('emailAlertsEnabled')
      .lean()) as { emailAlertsEnabled?: boolean } | null;

    return NextResponse.json({
      emailAlertsEnabled: dbUser?.emailAlertsEnabled !== false,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load account preferences' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const body = await req.json().catch(() => ({}));
    if (typeof body?.emailAlertsEnabled !== 'boolean') {
      return NextResponse.json(
        { error: 'emailAlertsEnabled boolean is required' },
        { status: 400 }
      );
    }

    await dbConnect();
    await User.findByIdAndUpdate(user.id, {
      $set: { emailAlertsEnabled: body.emailAlertsEnabled },
    });

    return NextResponse.json({ emailAlertsEnabled: body.emailAlertsEnabled });
  } catch {
    return NextResponse.json({ error: 'Failed to update preferences' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const rate = await checkSharedRateLimitWithMeta(`account-delete:${user.id}`, 5, 60 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many account deletion attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    if (user.role === 'admin') {
      return NextResponse.json(
        { error: 'Admin accounts cannot be self-deleted from this endpoint.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const confirmText = typeof body?.confirmText === 'string' ? body.confirmText.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (confirmText !== 'DELETE') {
      return NextResponse.json(
        { error: 'Please type DELETE to confirm permanent account deletion.' },
        { status: 400 }
      );
    }

    await dbConnect();
    const dbUser = await User.findById(user.id);
    if (!dbUser) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    if (dbUser.password) {
      if (!password || !bcrypt.compareSync(password, dbUser.password)) {
        return NextResponse.json({ error: 'Incorrect account password.' }, { status: 403 });
      }
    }

    const normalizedEmail = (dbUser.email || '').trim().toLowerCase();

    // Remove the authenticated user's own account and personal profile records
    await Promise.all([
      normalizedEmail ? Teacher.deleteMany({ email: normalizedEmail }) : Promise.resolve(),
      normalizedEmail ? NonTeacher.deleteMany({ email: normalizedEmail }) : Promise.resolve(),
      normalizedEmail ? ParentProfile.deleteMany({ userEmail: normalizedEmail }) : Promise.resolve(),
      normalizedEmail ? StudentProfile.deleteMany({ userEmail: normalizedEmail }) : Promise.resolve(),
      normalizedEmail ? HomeTuition.deleteMany({ userEmail: normalizedEmail }) : Promise.resolve(),
      Application.deleteMany({ userId: dbUser._id }),
      User.findByIdAndDelete(dbUser._id),
    ]);

    return NextResponse.json({
      deleted: true,
      message: 'Your account and associated personal profile data have been deleted.',
    });
  } catch (err) {
    console.error('Self-service account deletion error:', err);
    return NextResponse.json({ error: 'Failed to delete account.' }, { status: 500 });
  }
}
