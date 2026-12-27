import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion, {
  DISCUSSION_REPORT_STATUSES,
  type DiscussionReportStatus,
} from '@/model/Discussion';
import { requireAdmin } from '@/lib/security';
import { parseBoundedPagination } from '@/lib/discussionPrivacy';

type RawReportEntry = {
  reason?: string;
  details?: string;
  status?: string;
  moderatedAt?: Date | string | null;
  createdAt?: Date | string;
};

function normalizeReportStatus(rawStatus: unknown): DiscussionReportStatus {
  if (
    typeof rawStatus === 'string' &&
    (DISCUSSION_REPORT_STATUSES as readonly string[]).includes(rawStatus)
  ) {
    return rawStatus as DiscussionReportStatus;
  }
  return 'pending';
}

function summarizeTargetReports(reports: RawReportEntry[]) {
  const normalized = reports.map((r) => ({
    reason: r.reason || 'other',
    details: r.details || '',
    status: normalizeReportStatus(r.status),
    moderatedAt: r.moderatedAt || null,
    createdAt: r.createdAt || null,
  }));

  let overallStatus: DiscussionReportStatus = 'pending';
  if (normalized.some((r) => r.status === 'pending')) {
    overallStatus = 'pending';
  } else if (normalized.some((r) => r.status === 'reviewed')) {
    overallStatus = 'reviewed';
  } else if (normalized.length > 0) {
    overallStatus = 'dismissed';
  }

  let latestReportAt: string | null = null;
  for (const r of normalized) {
    if (!r.createdAt) continue;
    const iso = new Date(r.createdAt).toISOString();
    if (!latestReportAt || iso > latestReportAt) latestReportAt = iso;
  }

  return {
    reports: normalized,
    status: overallStatus,
    latestReportAt,
  };
}

// GET: Admin-only paginated moderation queue for reported discussions/replies (never exposes reporter IDs or emails)
export async function GET(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const { page, limit, skip } = parseBoundedPagination(
      searchParams.get('page'),
      searchParams.get('limit'),
      20,
      50
    );

    const statusParam = (searchParams.get('status') || 'all').trim().toLowerCase();
    const targetTypeParam = (searchParams.get('targetType') || 'all').trim().toLowerCase();

    const filter = {
      $or: [{ 'reports.0': { $exists: true } }, { 'replies.reports.0': { $exists: true } }],
    };

    // Projection excludes authorEmail, authorId, votes, and reporterId fields safely
    const docs = await Discussion.find(filter)
      .select(
        'title content category authorName authorRole createdAt updatedAt reports.reason reports.details reports.status reports.moderatedAt reports.createdAt replies._id replies.content replies.authorName replies.authorRole replies.createdAt replies.reports.reason replies.reports.details replies.reports.status replies.reports.moderatedAt replies.reports.createdAt'
      )
      .sort({ updatedAt: -1, _id: -1 })
      .limit(200)
      .lean();

    const allQueueItems: Array<{
      id: string;
      discussionId: string;
      replyId: string | null;
      targetType: 'discussion' | 'reply';
      title: string;
      category: string;
      authorName: string;
      authorRole: string;
      contentPreview: string;
      fullContent: string;
      reportCount: number;
      status: DiscussionReportStatus;
      latestReportAt: string | null;
      reports: ReturnType<typeof summarizeTargetReports>['reports'];
      createdAt: unknown;
    }> = [];

    const summary = {
      totalPending: 0,
      reportedDiscussions: 0,
      reportedReplies: 0,
      reviewedReports: 0,
      dismissedReports: 0,
      totalReports: 0,
    };

    for (const d of docs) {
      const threadReportsRaw = Array.isArray(d.reports) ? (d.reports as RawReportEntry[]) : [];
      if (threadReportsRaw.length > 0) {
        const meta = summarizeTargetReports(threadReportsRaw);
        summary.reportedDiscussions += 1;
        summary.totalReports += 1;
        if (meta.status === 'pending') summary.totalPending += 1;
        else if (meta.status === 'reviewed') summary.reviewedReports += 1;
        else if (meta.status === 'dismissed') summary.dismissedReports += 1;

        allQueueItems.push({
          id: `discussion:${String(d._id)}`,
          discussionId: String(d._id),
          replyId: null,
          targetType: 'discussion',
          title: d.title || 'Untitled Discussion',
          category: d.category || 'General',
          authorName: d.authorName || 'Anonymous',
          authorRole: d.authorRole || 'user',
          contentPreview: String(d.content || '').slice(0, 220),
          fullContent: String(d.content || ''),
          reportCount: meta.reports.length,
          status: meta.status,
          latestReportAt: meta.latestReportAt || (d.createdAt ? new Date(d.createdAt).toISOString() : null),
          reports: meta.reports,
          createdAt: d.createdAt,
        });
      }

      const replies = Array.isArray(d.replies) ? d.replies : [];
      for (const rep of replies) {
        const repReportsRaw = Array.isArray(rep.reports) ? (rep.reports as RawReportEntry[]) : [];
        if (repReportsRaw.length === 0) continue;

        const meta = summarizeTargetReports(repReportsRaw);
        summary.reportedReplies += 1;
        summary.totalReports += 1;
        if (meta.status === 'pending') summary.totalPending += 1;
        else if (meta.status === 'reviewed') summary.reviewedReports += 1;
        else if (meta.status === 'dismissed') summary.dismissedReports += 1;

        allQueueItems.push({
          id: `reply:${String(d._id)}:${String(rep._id)}`,
          discussionId: String(d._id),
          replyId: String(rep._id),
          targetType: 'reply',
          title: d.title || 'Untitled Discussion',
          category: d.category || 'General',
          authorName: rep.authorName || 'Anonymous',
          authorRole: rep.authorRole || 'user',
          contentPreview: String(rep.content || '').slice(0, 220),
          fullContent: String(rep.content || ''),
          reportCount: meta.reports.length,
          status: meta.status,
          latestReportAt: meta.latestReportAt || (rep.createdAt ? new Date(rep.createdAt).toISOString() : null),
          reports: meta.reports,
          createdAt: rep.createdAt,
        });
      }
    }

    const filtered = allQueueItems.filter((item) => {
      if (statusParam !== 'all' && item.status !== statusParam) return false;
      if (targetTypeParam !== 'all' && item.targetType !== targetTypeParam) return false;
      return true;
    });

    filtered.sort((a, b) => {
      const ta = a.latestReportAt ? Date.parse(a.latestReportAt) : 0;
      const tb = b.latestReportAt ? Date.parse(b.latestReportAt) : 0;
      return tb - ta;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pagedItems = filtered.slice(skip, skip + limit);

    return NextResponse.json({
      success: true,
      summary,
      data: pagedItems,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (err) {
    console.error('Admin Fetch Reports Error:', (err as Error).message);
    return NextResponse.json({ error: 'Failed to load reported discussions.' }, { status: 500 });
  }
}

// PATCH: Admin reviews or dismisses reports on a thread or reply
export async function PATCH(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const discussionId = typeof body.discussionId === 'string' ? body.discussionId.trim() : '';
    const replyId = typeof body.replyId === 'string' && body.replyId.trim() ? body.replyId.trim() : null;
    const rawAction = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'dismiss';

    if (!isValidObjectId(discussionId) || (replyId && !isValidObjectId(replyId))) {
      return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
    }

    if (rawAction !== 'review' && rawAction !== 'dismiss') {
      return NextResponse.json({ error: 'Invalid moderation action.' }, { status: 400 });
    }

    const targetStatus: DiscussionReportStatus = rawAction === 'review' ? 'reviewed' : 'dismissed';
    const now = new Date();

    await dbConnect();

    if (replyId) {
      const existing = (await Discussion.findById(discussionId)
        .select('replies._id replies.reports')
        .lean()) as {
        replies?: Array<{ _id?: unknown; reports?: RawReportEntry[] }>;
      } | null;
      const targetReply = existing?.replies?.find((r) => String(r._id) === replyId);
      if (!targetReply) {
        return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
      }
      if (!Array.isArray(targetReply.reports) || targetReply.reports.length === 0) {
        return NextResponse.json({ error: 'No reports found for this reply.' }, { status: 404 });
      }

      await Discussion.updateOne(
        { _id: discussionId },
        {
          $set: {
            'replies.$[rep].reports.$[].status': targetStatus,
            'replies.$[rep].reports.$[].moderatedAt': now,
          },
        },
        {
          arrayFilters: [{ 'rep._id': replyId }],
        }
      );

      return NextResponse.json({
        success: true,
        status: targetStatus,
        message: targetStatus === 'reviewed' ? 'Reply reports marked as reviewed.' : 'Reply reports dismissed.',
      });
    }

    const existingThread = (await Discussion.findById(discussionId)
      .select('reports')
      .lean()) as { reports?: RawReportEntry[] } | null;
    if (!existingThread) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }
    if (!Array.isArray(existingThread.reports) || existingThread.reports.length === 0) {
      return NextResponse.json({ error: 'No reports found for this discussion.' }, { status: 404 });
    }

    await Discussion.updateOne(
      { _id: discussionId },
      {
        $set: {
          'reports.$[].status': targetStatus,
          'reports.$[].moderatedAt': now,
        },
      }
    );

    return NextResponse.json({
      success: true,
      status: targetStatus,
      message: targetStatus === 'reviewed' ? 'Discussion reports marked as reviewed.' : 'Discussion reports dismissed.',
    });
  } catch (err) {
    console.error('Admin Moderate Reports Error:', (err as Error).message);
    return NextResponse.json({ error: 'Failed to update report status.' }, { status: 500 });
  }
}
