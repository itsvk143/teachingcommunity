import { after, NextResponse } from 'next/server';
import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Application, { APPLICATION_STATUSES, type ApplicationStatus } from '@/model/Application';
import Vacancy from '@/model/Vacancy';
import User from '@/model/User';
import { escapeHtml, requireAuth } from '@/lib/security';
import { isAuthorizedForVacancy } from '@/lib/vacancyAuth';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { sendTransactionalEmail } from '@/lib/email';
import { createNotificationSafe } from '@/lib/notifications';

function isValidStatus(value: unknown): value is ApplicationStatus {
  return typeof value === 'string' && (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await props.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ message: 'Invalid application ID' }, { status: 400 });
    }

    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(
      `app-stage:${user.id}:${clientIp}`,
      60,
      15 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { message: 'Too many status updates. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const hasStatus = body?.status !== undefined;
    const hasNotes = body?.employerNotes !== undefined;

    if (!hasStatus && !hasNotes) {
      return NextResponse.json(
        { message: 'Provide status or employerNotes to update' },
        { status: 400 }
      );
    }

    if (hasStatus && !isValidStatus(body.status)) {
      return NextResponse.json(
        { message: `Invalid status. Allowed values: ${APPLICATION_STATUSES.join(', ')}` },
        { status: 400 }
      );
    }

    if (hasNotes && typeof body.employerNotes !== 'string') {
      return NextResponse.json(
        { message: 'employerNotes must be a string' },
        { status: 400 }
      );
    }

    const trimmedNotes = hasNotes ? String(body.employerNotes).trim().slice(0, 2000) : undefined;

    await dbConnect();

    const application = await Application.findById(id);
    if (!application) {
      return NextResponse.json({ message: 'Application not found' }, { status: 404 });
    }

    const vacancy = (await Vacancy.findById(application.vacancyId)
      .select('jobTitle companyName postedBy contactEmail')
      .lean()) as {
      _id: unknown;
      jobTitle?: string;
      companyName?: string;
      postedBy?: unknown;
      contactEmail?: string;
    } | null;

    if (!vacancy) {
      return NextResponse.json({ message: 'Vacancy not found' }, { status: 404 });
    }

    const authorized = await isAuthorizedForVacancy(user, vacancy);
    if (!authorized) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const prevStatus: ApplicationStatus = isValidStatus(application.status)
      ? application.status
      : 'Applied';
    const nextStatus: ApplicationStatus = hasStatus ? body.status : prevStatus;
    const statusChanged = hasStatus && nextStatus !== prevStatus;

    if (hasStatus) {
      application.status = nextStatus;
    }
    if (trimmedNotes !== undefined) {
      application.employerNotes = trimmedNotes;
    }
    if (mongoose.isValidObjectId(user.id)) {
      application.updatedBy = new mongoose.Types.ObjectId(user.id);
    }

    if (statusChanged) {
      const historyNote =
        typeof body.note === 'string' && body.note.trim()
          ? body.note.trim().slice(0, 1000)
          : undefined;
      application.statusHistory.push({
        status: nextStatus,
        ...(historyNote ? { note: historyNote } : {}),
        ...(mongoose.isValidObjectId(user.id)
          ? { changedBy: new mongoose.Types.ObjectId(user.id) }
          : {}),
        changedByRole: user.role || 'recruiter',
        changedAt: new Date(),
      });
      if (application.statusHistory.length > 50) {
        application.statusHistory = application.statusHistory.slice(-50);
      }
    }

    await application.save();

    if (statusChanged && application.userId) {
      const applicantId = String(application.userId);
      const jobTitle = vacancy.jobTitle || 'Vacancy';
      const companyName = vacancy.companyName || 'Employer';

      after(async () => {
        try {
          await createNotificationSafe({
            userId: applicantId,
            type: 'application_stage',
            title: `Application ${nextStatus}`,
            body: `Your application for ${jobTitle} at ${companyName} moved to ${nextStatus}.`,
            href: '/dashboard',
          });

          await dbConnect();
          const candidate = (await User.findById(applicantId)
            .select('name email emailAlertsEnabled')
            .lean()) as { name?: string; email?: string; emailAlertsEnabled?: boolean } | null;

          if (!candidate?.email || candidate.emailAlertsEnabled === false) return;

          const safeName = escapeHtml(candidate.name || 'Candidate');
          const safeJob = escapeHtml(jobTitle);
          const safeCompany = escapeHtml(companyName);
          const safeStage = escapeHtml(nextStatus);

          await sendTransactionalEmail({
            to: candidate.email,
            subject: `Application Update: ${nextStatus} — ${jobTitle}`,
            html: `
              <div style="font-family: Arial, sans-serif; color: #1f2937; padding: 20px;">
                <h2 style="color: #2563eb; margin-top: 0;">Application Status Updated</h2>
                <p>Hello ${safeName},</p>
                <p>Your application for <strong>${safeJob}</strong> at <strong>${safeCompany}</strong> has been updated to:</p>
                <p style="display:inline-block;padding:6px 14px;border-radius:9999px;background:#eff6ff;color:#1d4ed8;font-weight:bold;">
                  ${safeStage}
                </p>
                <p style="margin-top: 16px;">Log in to your TeachingCommunity dashboard to review your latest application progress.</p>
                <p style="color: #6b7280; font-size: 12px; margin-top: 24px;">— TeachingCommunity Team</p>
              </div>
            `,
          });
        } catch (err) {
          console.error('Candidate stage email notification failed:', err instanceof Error ? err.message : 'error');
        }
      });
    }

    return NextResponse.json({
      _id: String(application._id),
      status: application.status,
      employerNotes: application.employerNotes || '',
      statusHistory: application.statusHistory || [],
      updatedAt: application.updatedAt,
    });
  } catch (err) {
    console.error('PATCH /api/applications/[id] error:', err);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await props.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ message: 'Invalid application ID' }, { status: 400 });
    }

    await dbConnect();
    const application = await Application.findById(id);
    if (!application) {
      return NextResponse.json({ message: 'Application not found' }, { status: 404 });
    }

    const isOwner = Boolean(user.id && String(application.userId) === String(user.id));
    if (!isOwner && user.role !== 'admin') {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    await Application.deleteOne({ _id: id });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error('DELETE /api/applications/[id] error:', err);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
