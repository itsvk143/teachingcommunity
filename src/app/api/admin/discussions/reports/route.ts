import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { requireAdmin } from '@/lib/security';
import { parseBoundedPagination } from '@/lib/discussionPrivacy';

// GET: Admin-only paginated moderation queue for reported discussions/replies (never exposes reporter IDs publicly)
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

    const filter = {
      $or: [{ 'reports.0': { $exists: true } }, { 'replies.reports.0': { $exists: true } }],
    };

    const [docs, total] = await Promise.all([
      Discussion.find(filter)
        .select('title category authorName reports replies._id replies.content replies.authorName replies.reports createdAt')
        .sort({ updatedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Discussion.countDocuments(filter),
    ]);

    const items = docs.map((d) => {
      const threadReports = Array.isArray(d.reports)
        ? d.reports.map((r) => ({ reason: r.reason, details: r.details || '', createdAt: r.createdAt }))
        : [];
      const flaggedReplies = Array.isArray(d.replies)
        ? d.replies
            .filter((rep) => Array.isArray(rep.reports) && rep.reports.length > 0)
            .map((rep) => ({
              replyId: rep._id,
              authorName: rep.authorName || 'Anonymous',
              contentPreview: String(rep.content || '').slice(0, 200),
              reportCount: rep.reports?.length || 0,
              reports: ((rep.reports || []) as Array<{ reason?: string; details?: string; createdAt?: Date }>).map((r) => ({
                reason: r.reason,
                details: r.details || '',
                createdAt: r.createdAt,
              })),
            }))
        : [];

      return {
        _id: d._id,
        title: d.title,
        category: d.category,
        authorName: d.authorName || 'Anonymous',
        threadReportCount: threadReports.length,
        threadReports,
        flaggedReplies,
        createdAt: d.createdAt,
      };
    });

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return NextResponse.json({
      success: true,
      data: items,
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

// PATCH: Admin dismisses reports on a thread or reply
export async function PATCH(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const body = await req.json().catch(() => null);
    const discussionId = typeof body?.discussionId === 'string' ? body.discussionId.trim() : '';
    const replyId = typeof body?.replyId === 'string' && body.replyId.trim() ? body.replyId.trim() : null;

    if (!isValidObjectId(discussionId) || (replyId && !isValidObjectId(replyId))) {
      return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
    }

    await dbConnect();

    if (replyId) {
      const updated = await Discussion.findOneAndUpdate(
        { _id: discussionId, 'replies._id': replyId },
        { $unset: { 'replies.$.reports': '' } },
        { new: true }
      );
      if (!updated) {
        return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: 'Reply reports dismissed.' });
    }

    const updated = await Discussion.findByIdAndUpdate(
      discussionId,
      { $unset: { reports: '' } },
      { new: true }
    );
    if (!updated) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: 'Discussion reports dismissed.' });
  } catch (err) {
    console.error('Admin Dismiss Reports Error:', (err as Error).message);
    return NextResponse.json({ error: 'Failed to dismiss reports.' }, { status: 500 });
  }
}
