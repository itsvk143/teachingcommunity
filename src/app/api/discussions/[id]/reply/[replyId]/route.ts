import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { checkUserSuspension, getSessionUser } from '@/lib/security';
import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';
import {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  enforceDiscussionRateLimit,
  parseJsonBodyWithLimit,
  serializeDiscussionReply,
  validateDiscussionReplyPayload,
} from '@/lib/discussionPrivacy';

// PATCH: Reply author-only edit (preserves createdAt, records editedAt & isEdited)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; replyId: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userRole = sessionUser.role;
    if (!userRole || userRole === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration before editing replies.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('edit', req, sessionUser.id))) {
      return NextResponse.json(
        { error: 'Too many edit requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const { id, replyId } = await params;
    if (!isValidObjectId(id) || !isValidObjectId(replyId)) {
      return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
    }

    const parsedBody = await parseJsonBodyWithLimit(req, DISCUSSION_LIMITS.MAX_REPLY_BODY_BYTES);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }

    const validation = validateDiscussionReplyPayload(parsedBody.data);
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
      .select('authorId category replies._id replies.authorId')
      .lean()) as {
      authorId?: string;
      category?: string;
      replies?: Array<{ _id?: unknown; authorId?: string }>;
    } | null;

    if (!existing) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    const targetReply = existing.replies?.find((r) => String(r._id) === String(replyId));
    if (!targetReply) {
      return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
    }

    if (String(targetReply.authorId) !== String(sessionUser.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Only the reply author can edit this reply.' },
        { status: 403 }
      );
    }

    const now = new Date();
    const updated = await Discussion.findOneAndUpdate(
      {
        _id: id,
        replies: { $elemMatch: { _id: replyId, authorId: String(sessionUser.id) } },
      },
      {
        $set: {
          'replies.$.content': validation.content,
          'replies.$.isEdited': true,
          'replies.$.editedAt': now,
          'replies.$.updatedAt': now,
        },
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
    }

    const savedReply = updated.replies.id(replyId);
    const viewer = buildDiscussionViewer(sessionUser, false);
    const canAccess = canRoleAccessDiscussionCategory(userRole, existing.category);
    return NextResponse.json(
      serializeDiscussionReply(savedReply, existing.authorId ? String(existing.authorId) : '', viewer, canAccess)
    );
  } catch (error) {
    console.error('Edit Reply Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to update reply.' },
      { status: 500 }
    );
  }
}

// DELETE: Reply author or Admin delete
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; replyId: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, replyId } = await params;
    if (!isValidObjectId(id) || !isValidObjectId(replyId)) {
      return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
    }

    await dbConnect();

    if (sessionUser.role !== 'admin') {
      const suspension = await checkUserSuspension(sessionUser.id, sessionUser.email);
      if (suspension.suspended) {
        return NextResponse.json(
          { error: suspension.message || 'Your account is suspended.' },
          { status: 403 }
        );
      }
    }

    const existing = (await Discussion.findById(id)
      .select('replies._id replies.authorId')
      .lean()) as { replies?: Array<{ _id?: unknown; authorId?: string }> } | null;

    if (!existing) {
      return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
    }

    const targetReply = existing.replies?.find((r) => String(r._id) === String(replyId));
    if (!targetReply) {
      return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
    }

    const isReplyAuthor = String(targetReply.authorId) === String(sessionUser.id);
    if (sessionUser.role !== 'admin' && !isReplyAuthor) {
      return NextResponse.json(
        { error: 'Forbidden: Only the reply author or an admin can delete this reply.' },
        { status: 403 }
      );
    }

    await Discussion.findOneAndUpdate(
      { _id: id, 'replies._id': replyId },
      { $pull: { replies: { _id: replyId } } },
      { new: true }
    );

    return NextResponse.json({ success: true, message: 'Reply deleted successfully.' });
  } catch (error) {
    console.error('Delete Reply Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to delete reply.' },
      { status: 500 }
    );
  }
}
