import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { checkUserSuspension, getSessionUser } from '@/lib/security';
import { canRoleAccessDiscussionCategory, getAllowedDiscussionCategories } from '@/lib/discussionCategories';
import {
  DISCUSSION_LIMITS,
  enforceDiscussionRateLimit,
  parseJsonBodyWithLimit,
  rateLimitExceededResponse,
  serializeVoteResponse,
} from '@/lib/discussionPrivacy';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; replyId: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to vote.' },
        { status: 401 }
      );
    }

    const { id: userId, role, email } = sessionUser;
    if (!role || role === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration to vote.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('vote', req, userId))) {
      const rl = rateLimitExceededResponse('vote', 'Too many vote requests. Please slow down.');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    const { id, replyId } = await params;
    if (!isValidObjectId(id) || !isValidObjectId(replyId)) {
      return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
    }

    const parsedBody = await parseJsonBodyWithLimit(req, DISCUSSION_LIMITS.MAX_VOTE_BODY_BYTES);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }

    const action = parsedBody.data.action;
    if (action !== 'upvote' && action !== 'downvote') {
      return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(userId, email);
    if (suspension.suspended) {
      return NextResponse.json(
        { error: suspension.message || 'Your account is suspended from participating in discussions.' },
        { status: 403 }
      );
    }

    const categoryScope =
      role === 'admin' ? {} : { category: { $in: getAllowedDiscussionCategories(role) } };

    // Concurrency-safe atomic positional updates using $elemMatch + $addToSet / $pull
    type ReplyVoteDoc = {
      replies?: Array<{ _id?: unknown; upvotes?: string[]; downvotes?: string[] }>;
    };
    let updatedDoc: ReplyVoteDoc | null = null;

    if (action === 'upvote') {
      updatedDoc = (await Discussion.findOneAndUpdate(
        {
          _id: id,
          ...categoryScope,
          replies: { $elemMatch: { _id: replyId, upvotes: userId } },
        },
        { $pull: { 'replies.$.upvotes': userId } },
        { new: true, projection: { 'replies._id': 1, 'replies.upvotes': 1, 'replies.downvotes': 1 } }
      ).lean()) as ReplyVoteDoc | null;

      if (!updatedDoc) {
        updatedDoc = (await Discussion.findOneAndUpdate(
          {
            _id: id,
            ...categoryScope,
            replies: { $elemMatch: { _id: replyId, upvotes: { $ne: userId } } },
          },
          {
            $addToSet: { 'replies.$.upvotes': userId },
            $pull: { 'replies.$.downvotes': userId },
          },
          { new: true, projection: { 'replies._id': 1, 'replies.upvotes': 1, 'replies.downvotes': 1 } }
        ).lean()) as ReplyVoteDoc | null;
      }
    } else {
      updatedDoc = (await Discussion.findOneAndUpdate(
        {
          _id: id,
          ...categoryScope,
          replies: { $elemMatch: { _id: replyId, downvotes: userId } },
        },
        { $pull: { 'replies.$.downvotes': userId } },
        { new: true, projection: { 'replies._id': 1, 'replies.upvotes': 1, 'replies.downvotes': 1 } }
      ).lean()) as ReplyVoteDoc | null;

      if (!updatedDoc) {
        updatedDoc = (await Discussion.findOneAndUpdate(
          {
            _id: id,
            ...categoryScope,
            replies: { $elemMatch: { _id: replyId, downvotes: { $ne: userId } } },
          },
          {
            $addToSet: { 'replies.$.downvotes': userId },
            $pull: { 'replies.$.upvotes': userId },
          },
          { new: true, projection: { 'replies._id': 1, 'replies.upvotes': 1, 'replies.downvotes': 1 } }
        ).lean()) as ReplyVoteDoc | null;
      }
    }

    let reply = updatedDoc?.replies?.find((r) => String(r._id) === String(replyId));

    if (!reply) {
      const checkDoc = (await Discussion.findById(id)
        .select('category replies._id replies.upvotes replies.downvotes')
        .lean()) as {
        category?: string;
        replies?: Array<{ _id?: unknown; upvotes?: string[]; downvotes?: string[] }>;
      } | null;

      if (!checkDoc) {
        return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
      }
      if (!canRoleAccessDiscussionCategory(role, checkDoc.category)) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
      reply = checkDoc.replies?.find((r) => String(r._id) === String(replyId));
      if (!reply) {
        return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
      }
    }

    return NextResponse.json(
      serializeVoteResponse(reply.upvotes, reply.downvotes, userId)
    );
  } catch (error) {
    console.error('Vote Reply Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to record vote.' },
      { status: 500 }
    );
  }
}
