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
  { params }: { params: Promise<{ id: string }> }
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

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID.' }, { status: 400 });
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

    // Concurrency-safe atomic toggle/switch using $pull + $addToSet (zero read-modify-save)
    let updated: { upvotes?: string[]; downvotes?: string[] } | null = null;

    if (action === 'upvote') {
      updated = (await Discussion.findOneAndUpdate(
        { _id: id, ...categoryScope, upvotes: userId },
        { $pull: { upvotes: userId } },
        { new: true, projection: { upvotes: 1, downvotes: 1 } }
      ).lean()) as { upvotes?: string[]; downvotes?: string[] } | null;

      if (!updated) {
        updated = (await Discussion.findOneAndUpdate(
          { _id: id, ...categoryScope, upvotes: { $ne: userId } },
          { $addToSet: { upvotes: userId }, $pull: { downvotes: userId } },
          { new: true, projection: { upvotes: 1, downvotes: 1 } }
        ).lean()) as { upvotes?: string[]; downvotes?: string[] } | null;
      }
    } else {
      updated = (await Discussion.findOneAndUpdate(
        { _id: id, ...categoryScope, downvotes: userId },
        { $pull: { downvotes: userId } },
        { new: true, projection: { upvotes: 1, downvotes: 1 } }
      ).lean()) as { upvotes?: string[]; downvotes?: string[] } | null;

      if (!updated) {
        updated = (await Discussion.findOneAndUpdate(
          { _id: id, ...categoryScope, downvotes: { $ne: userId } },
          { $addToSet: { downvotes: userId }, $pull: { upvotes: userId } },
          { new: true, projection: { upvotes: 1, downvotes: 1 } }
        ).lean()) as { upvotes?: string[]; downvotes?: string[] } | null;
      }
    }

    if (!updated) {
      const checkDoc = (await Discussion.findById(id)
        .select('category upvotes downvotes')
        .lean()) as { category?: string; upvotes?: string[]; downvotes?: string[] } | null;

      if (!checkDoc) {
        return NextResponse.json({ error: 'Discussion not found.' }, { status: 404 });
      }
      if (!canRoleAccessDiscussionCategory(role, checkDoc.category)) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
      updated = checkDoc;
    }

    return NextResponse.json(
      serializeVoteResponse(updated.upvotes, updated.downvotes, userId)
    );
  } catch (error) {
    console.error('Vote Discussion Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to record vote.' },
      { status: 500 }
    );
  }
}
