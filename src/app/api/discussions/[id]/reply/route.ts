import { after, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion, { MAX_REPLIES_PER_THREAD } from '@/model/Discussion';
import { checkUserSuspension, getSessionUser } from '@/lib/security';
import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';
import { createNotificationSafe } from '@/lib/notifications';
import {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  enforceDiscussionRateLimit,
  parseJsonBodyWithLimit,
  rateLimitExceededResponse,
  serializeDiscussionReply,
  validateDiscussionReplyPayload,
} from '@/lib/discussionPrivacy';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to reply.' },
        { status: 401 }
      );
    }

    const { role, id: userId, email, name } = sessionUser;
    if (!role || role === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration before replying.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('reply', req, userId))) {
      const rl = rateLimitExceededResponse('reply', 'Rate limit exceeded. Please wait before posting another reply.');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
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
    const suspension = await checkUserSuspension(userId, email);
    if (suspension.suspended) {
      return NextResponse.json(
        {
          error: suspension.message || 'Your account is suspended from participating in discussions.',
          code: 'SUSPENDED',
        },
        { status: 403 }
      );
    }

    const existingThread = (await Discussion.findById(id)
      .select('category authorId')
      .lean()) as { category?: string; authorId?: string } | null;

    if (!existingThread) {
      return NextResponse.json(
        { error: 'Discussion thread not found.' },
        { status: 404 }
      );
    }

    if (!canRoleAccessDiscussionCategory(role, existingThread.category)) {
      return NextResponse.json(
        { error: 'Forbidden: Your account role cannot reply in this discussion category.' },
        { status: 403 }
      );
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const newReply = {
      content: validation.content,
      authorId: userId,
      authorEmail: normalizedEmail,
      authorName: typeof name === 'string' && name.trim() ? name.trim() : 'Anonymous',
      authorRole: role,
      createdAt: new Date(),
    };

    const lastReplyIdx = MAX_REPLIES_PER_THREAD - 1;
    const updatedDiscussion = await Discussion.findOneAndUpdate(
      {
        _id: id,
        [`replies.${lastReplyIdx}`]: { $exists: false },
      },
      {
        $push: { replies: newReply },
        $set: { updatedAt: new Date() },
      },
      { new: true, runValidators: true }
    );

    if (!updatedDiscussion) {
      return NextResponse.json(
        {
          error: `This discussion thread has reached the maximum reply limit (${MAX_REPLIES_PER_THREAD}). Please start a follow-up discussion.`,
        },
        { status: 409 }
      );
    }

    const savedReply = updatedDiscussion.replies[updatedDiscussion.replies.length - 1] || newReply;
    const viewer = buildDiscussionViewer(sessionUser, false);
    const threadAuthorId = existingThread.authorId ? String(existingThread.authorId) : '';

    if (threadAuthorId && threadAuthorId !== String(userId)) {
      const replierLabel = typeof name === 'string' && name.trim() ? name.trim() : 'A member';
      after(async () => {
        await createNotificationSafe({
          userId: threadAuthorId,
          type: 'discussion_reply',
          title: 'New Discussion Reply',
          body: `${replierLabel} replied to your discussion thread.`,
          href: `/discussion/${id}`,
        });
      });
    }

    return NextResponse.json(
      serializeDiscussionReply(savedReply, threadAuthorId, viewer, true),
      { status: 201 }
    );
  } catch (error) {
    console.error('Add Reply Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to add reply.' },
      { status: 500 }
    );
  }
}
