import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion, { MAX_REPORTS_PER_TARGET } from '@/model/Discussion';
import { checkUserSuspension, getSessionUser } from '@/lib/security';
import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';
import {
  DISCUSSION_LIMITS,
  enforceDiscussionRateLimit,
  parseJsonBodyWithLimit,
  rateLimitExceededResponse,
  validateReportPayload,
} from '@/lib/discussionPrivacy';

// Bounded embedded reporting on threads or replies (M0-compatible: zero extra collection, max 25 unique reports/target)
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to submit a report.' },
        { status: 401 }
      );
    }

    const { id: userId, role, email } = sessionUser;
    if (!role || role === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration before reporting.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('report', req, userId))) {
      const rl = rateLimitExceededResponse('report', 'Too many report submissions. Please wait before trying again.');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
    }

    const parsedBody = await parseJsonBodyWithLimit(req, DISCUSSION_LIMITS.MAX_REPORT_BODY_BYTES);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }

    const rawReplyId = parsedBody.data.replyId;
    const replyId = typeof rawReplyId === 'string' && rawReplyId.trim() ? rawReplyId.trim() : null;
    if (replyId && !isValidObjectId(replyId)) {
      return NextResponse.json({ error: 'Invalid reply ID.' }, { status: 400 });
    }

    const validation = validateReportPayload(parsedBody.data);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(userId, email);
    if (suspension.suspended) {
      return NextResponse.json(
        { error: suspension.message || 'Your account is suspended.' },
        { status: 403 }
      );
    }

    const thread = (await Discussion.findById(id)
      .select('category authorId reports replies._id replies.authorId replies.reports')
      .lean()) as {
      category?: string;
      authorId?: string;
      reports?: Array<{ reporterId?: string }>;
      replies?: Array<{ _id?: unknown; authorId?: string; reports?: Array<{ reporterId?: string }> }>;
    } | null;

    if (!thread) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    if (role !== 'admin' && !canRoleAccessDiscussionCategory(role, thread.category)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const reportEntry = {
      reporterId: String(userId),
      reason: validation.reason,
      details: validation.details,
      createdAt: new Date(),
    };

    const lastIdx = MAX_REPORTS_PER_TARGET - 1;

    if (replyId) {
      const targetReply = thread.replies?.find((r) => String(r._id) === replyId);
      if (!targetReply) {
        return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
      }
      if (String(targetReply.authorId) === String(userId)) {
        return NextResponse.json({ error: 'You cannot report your own reply.' }, { status: 400 });
      }
      const existingReports = Array.isArray(targetReply.reports) ? targetReply.reports : [];
      if (existingReports.some((r) => String(r.reporterId) === String(userId))) {
        return NextResponse.json({ error: 'You have already reported this reply.' }, { status: 409 });
      }
      if (existingReports.length >= MAX_REPORTS_PER_TARGET) {
        return NextResponse.json({ error: 'This reply is already flagged for moderator review.' }, { status: 409 });
      }

      const updated = await Discussion.findOneAndUpdate(
        {
          _id: id,
          replies: {
            $elemMatch: {
              _id: replyId,
              'reports.reporterId': { $ne: String(userId) },
              [`reports.${lastIdx}`]: { $exists: false },
            },
          },
        },
        { $push: { 'replies.$.reports': reportEntry } },
        { new: true }
      );

      if (!updated) {
        return NextResponse.json({ error: 'This reply has already been reported.' }, { status: 409 });
      }

      return NextResponse.json(
        { success: true, message: 'Report submitted for moderation review.' },
        { status: 201 }
      );
    }

    if (String(thread.authorId) === String(userId)) {
      return NextResponse.json({ error: 'You cannot report your own discussion.' }, { status: 400 });
    }
    const existingThreadReports = Array.isArray(thread.reports) ? thread.reports : [];
    if (existingThreadReports.some((r) => String(r.reporterId) === String(userId))) {
      return NextResponse.json({ error: 'You have already reported this discussion.' }, { status: 409 });
    }
    if (existingThreadReports.length >= MAX_REPORTS_PER_TARGET) {
      return NextResponse.json({ error: 'This discussion is already flagged for moderator review.' }, { status: 409 });
    }

    const updated = await Discussion.findOneAndUpdate(
      {
        _id: id,
        'reports.reporterId': { $ne: String(userId) },
        [`reports.${lastIdx}`]: { $exists: false },
      },
      { $push: { reports: reportEntry } },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: 'This discussion has already been reported.' }, { status: 409 });
    }

    return NextResponse.json(
      { success: true, message: 'Report submitted for moderation review.' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Report Discussion Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to submit report.' },
      { status: 500 }
    );
  }
}
