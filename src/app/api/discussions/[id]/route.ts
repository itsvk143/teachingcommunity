import { NextResponse } from 'next/server';
import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { checkUserSuspension, getSessionUser } from '@/lib/security';
import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';
import {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  enforceDiscussionRateLimit,
  parseBoundedPagination,
  parseJsonBodyWithLimit,
  rateLimitExceededResponse,
  serializeDiscussionDetail,
  validateDiscussionEditPayload,
} from '@/lib/discussionPrivacy';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to view discussions.' },
        { status: 401 }
      );
    }

    const userRole = sessionUser.role;
    if (!userRole || userRole === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration to view discussions.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('detail', req, sessionUser.id))) {
      const rl = rateLimitExceededResponse('detail');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(sessionUser.id, sessionUser.email);
    if (suspension.suspended) {
      return NextResponse.json(
        {
          error: suspension.message || 'Your account is suspended from accessing discussions.',
          code: 'SUSPENDED',
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const replyPagination = parseBoundedPagination(
      searchParams.get('replyPage'),
      searchParams.get('replyLimit'),
      DISCUSSION_LIMITS.DEFAULT_REPLIES_PAGE_SIZE,
      DISCUSSION_LIMITS.MAX_REPLIES_PAGE_SIZE
    );

    const [discussion] = (await Discussion.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      {
        $project: {
          title: 1,
          content: 1,
          category: 1,
          authorId: 1,
          authorName: 1,
          authorRole: 1,
          upvotes: 1,
          downvotes: 1,
          isEdited: 1,
          editedAt: 1,
          createdAt: 1,
          updatedAt: 1,
          replyCount: { $size: { $ifNull: ['$replies', []] } },
          replies: {
            $slice: [{ $ifNull: ['$replies', []] }, replyPagination.skip, replyPagination.limit],
          },
        },
      },
      { $project: { 'replies.reports': 0 } },
    ])) as Array<{ category?: string }>;

    if (!discussion) {
      return NextResponse.json(
        { error: 'Discussion not found.' },
        { status: 404 }
      );
    }

    if (userRole !== 'admin' && !canRoleAccessDiscussionCategory(userRole, discussion.category)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const viewer = buildDiscussionViewer(sessionUser, false);
    return NextResponse.json(serializeDiscussionDetail(discussion, viewer, replyPagination));
  } catch (err) {
    console.error('Fetch Single Discussion Error:', (err as Error).message);
    return NextResponse.json(
      { error: 'Failed to fetch discussion.' },
      { status: 500 }
    );
  }
}

// PATCH: Author-only discussion edit (server identity ownership check)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to edit discussions.' },
        { status: 401 }
      );
    }

    const userRole = sessionUser.role;
    if (!userRole || userRole === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration before editing discussions.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('edit', req, sessionUser.id))) {
      return NextResponse.json(
        { error: 'Too many edit requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
    }

    const parsedBody = await parseJsonBodyWithLimit(req, DISCUSSION_LIMITS.MAX_EDIT_BODY_BYTES);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }

    const validation = validateDiscussionEditPayload(parsedBody.data);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(sessionUser.id, sessionUser.email);
    if (suspension.suspended) {
      return NextResponse.json(
        { error: suspension.message || 'Your account is suspended.' },
        { status: 403 }
      );
    }

    const existing = (await Discussion.findById(id)
      .select('authorId category')
      .lean()) as { authorId?: string; category?: string } | null;

    if (!existing) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    if (String(existing.authorId) !== String(sessionUser.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Only the original author can edit this discussion.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const replyPagination = parseBoundedPagination(
      searchParams.get('replyPage'),
      searchParams.get('replyLimit'),
      DISCUSSION_LIMITS.DEFAULT_REPLIES_PAGE_SIZE,
      DISCUSSION_LIMITS.MAX_REPLIES_PAGE_SIZE
    );

    const now = new Date();
    const updateFields: Record<string, unknown> = {
      isEdited: true,
      editedAt: now,
    };
    if (validation.title !== undefined) updateFields.title = validation.title;
    if (validation.content !== undefined) updateFields.content = validation.content;

    const updated = await Discussion.findOneAndUpdate(
      { _id: id, authorId: String(sessionUser.id) },
      { $set: updateFields },
      {
        new: true,
        runValidators: true,
        projection: {
          reports: 0,
          'replies.reports': 0,
          replies: { $slice: [replyPagination.skip, replyPagination.limit] },
        },
      }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    const countAgg = (await Discussion.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      { $project: { replyCount: { $size: { $ifNull: ['$replies', []] } } } },
    ])) as Array<{ replyCount?: number }>;

    const totalCount = countAgg[0]?.replyCount;
    const payloadDoc =
      typeof totalCount === 'number'
        ? { ...(updated as Record<string, unknown>), replyCount: totalCount }
        : updated;

    const viewer = buildDiscussionViewer(sessionUser, false);
    return NextResponse.json(serializeDiscussionDetail(payloadDoc, viewer, replyPagination));
  } catch (err) {
    console.error('Edit Discussion Error:', (err as Error).message);
    return NextResponse.json(
      { error: 'Failed to update discussion.' },
      { status: 500 }
    );
  }
}

// DELETE: Author or Admin delete
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
    }

    await dbConnect();
    const isAdmin = sessionUser.role === 'admin';
    if (!isAdmin) {
      const suspension = await checkUserSuspension(sessionUser.id, sessionUser.email);
      if (suspension.suspended) {
        return NextResponse.json(
          { error: suspension.message || 'Your account is suspended.' },
          { status: 403 }
        );
      }
    }

    const existing = (await Discussion.findById(id)
      .select('authorId')
      .lean()) as { authorId?: string } | null;

    if (!existing) {
      return NextResponse.json(
        { error: 'Discussion not found.' },
        { status: 404 }
      );
    }

    const isAuthor = String(existing.authorId) === String(sessionUser.id);
    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { error: 'Forbidden: Only the author or an admin can delete this discussion.' },
        { status: 403 }
      );
    }

    await Discussion.findByIdAndDelete(id);

    return NextResponse.json({ success: true, message: 'Thread deleted successfully.' });
  } catch (err) {
    console.error('Delete Thread Error:', (err as Error).message);
    return NextResponse.json(
      { error: 'Failed to delete thread.' },
      { status: 500 }
    );
  }
}
