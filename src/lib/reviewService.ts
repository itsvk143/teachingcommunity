import { NextResponse } from 'next/server';
import mongoose, { isValidObjectId, type Model } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import { isOwnerOrAdmin, requireAuth } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';

export const MAX_REVIEW_COMMENT_LENGTH = 2000;
export const MAX_REVIEW_REPLY_LENGTH = 2000;

export interface ReviewEntityConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  entityType: 'coaching' | 'school';
  entityLabel: 'institute' | 'school';
  notFoundLabel: string;
}

interface ReviewSubdoc {
  _id?: mongoose.Types.ObjectId | string;
  userId?: mongoose.Types.ObjectId | string;
  userName?: string;
  rating: number;
  comment: string;
  review_category?: string;
  createdAt?: Date;
  reply?: {
    text?: string;
    createdAt?: Date;
  };
}

interface ReviewParentDoc {
  _id: mongoose.Types.ObjectId;
  email?: string;
  owner_user_id?: string;
  platform_rating?: number;
  platform_reviews_count?: number;
  platform_reviews: ReviewSubdoc[];
  save: () => Promise<unknown>;
}

export function validateReviewInput(
  rating: unknown,
  comment: unknown
): { ok: true; rating: number; comment: string } | { ok: false; error: string } {
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    return { ok: false, error: 'Valid integer rating (1-5) and comment are required' };
  }
  if (typeof comment !== 'string' || !comment.trim()) {
    return { ok: false, error: 'Valid integer rating (1-5) and comment are required' };
  }
  const trimmed = comment.trim();
  if (trimmed.length > MAX_REVIEW_COMMENT_LENGTH) {
    return {
      ok: false,
      error: `Review comment must be ${MAX_REVIEW_COMMENT_LENGTH} characters or fewer`,
    };
  }
  return { ok: true, rating: numRating, comment: trimmed };
}

export function validateReplyInput(
  replyText: unknown
): { ok: true; replyText: string } | { ok: false; error: string } {
  if (typeof replyText !== 'string' || !replyText.trim()) {
    return { ok: false, error: 'Reply text is required' };
  }
  const trimmed = replyText.trim();
  if (trimmed.length > MAX_REVIEW_REPLY_LENGTH) {
    return {
      ok: false,
      error: `Reply must be ${MAX_REVIEW_REPLY_LENGTH} characters or fewer`,
    };
  }
  return { ok: true, replyText: trimmed };
}

export function computeReviewStats(reviews: ReviewSubdoc[]): {
  platform_rating: number;
  platform_reviews_count: number;
} {
  const count = Array.isArray(reviews) ? reviews.length : 0;
  if (count === 0) {
    return { platform_rating: 0, platform_reviews_count: 0 };
  }
  const total = reviews.reduce((acc, item) => acc + (Number(item?.rating) || 0), 0);
  return {
    platform_rating: total / count,
    platform_reviews_count: count,
  };
}

async function parseJsonSafe(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return null;
    }
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function handleCreateReview(
  req: Request,
  id: string,
  config: ReviewEntityConfig
): Promise<NextResponse> {
  try {
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: `Invalid ${config.entityType} ID` }, { status: 400 });
    }

    const auth = await requireAuth({ checkSuspension: true });
    if (auth.error) return auth.error;
    const { user } = auth;

    if (!user.id || !isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey = `${user.id}:${getRequestClientIp(req)}`;
    const rate = await checkSharedRateLimitWithMeta(
      `review-post:${config.entityType}:${actorKey}`,
      15,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many review submissions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await parseJsonSafe(req);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const validated = validateReviewInput(body.rating, body.comment);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const userObjectId = new mongoose.Types.ObjectId(user.id);
    const userRole = user.role || 'student';
    const reviewCategory = ['teacher', 'non-teacher'].includes(userRole) ? 'staff' : 'general';

    const newReview = {
      userId: userObjectId,
      userName: user.name || 'User',
      rating: validated.rating,
      comment: validated.comment,
      review_category: reviewCategory,
      createdAt: new Date(),
    };

    await dbConnect();

    const updatedDoc = (await config.model.findOneAndUpdate(
      {
        _id: id,
        'platform_reviews.userId': { $ne: userObjectId },
      },
      {
        $push: { platform_reviews: newReview },
      },
      { new: true }
    )) as ReviewParentDoc | null;

    if (!updatedDoc) {
      const exists = await config.model.exists({ _id: id });
      if (!exists) {
        return NextResponse.json({ error: config.notFoundLabel }, { status: 404 });
      }
      return NextResponse.json(
        { error: `You have already reviewed this ${config.entityLabel}` },
        { status: 400 }
      );
    }

    const stats = computeReviewStats(updatedDoc.platform_reviews);
    await config.model.findByIdAndUpdate(id, {
      platform_rating: stats.platform_rating,
      platform_reviews_count: stats.platform_reviews_count,
    });

    const savedReview =
      updatedDoc.platform_reviews.find((r) => r.userId?.toString() === user.id) || newReview;

    return NextResponse.json({
      message: 'Review added',
      review: savedReview,
      stats,
    });
  } catch (error) {
    console.error(`Error creating ${config.entityType} review:`, (error as Error).message);
    return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
  }
}

export async function handlePatchReview(
  req: Request,
  id: string,
  config: ReviewEntityConfig
): Promise<NextResponse> {
  try {
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: `Invalid ${config.entityType} ID` }, { status: 400 });
    }

    const auth = await requireAuth({ checkSuspension: true });
    if (auth.error) return auth.error;
    const { user } = auth;

    if (!user.id || !isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey = `${user.id}:${getRequestClientIp(req)}`;
    const rate = await checkSharedRateLimitWithMeta(
      `review-patch:${config.entityType}:${actorKey}`,
      20,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many review updates. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await parseJsonSafe(req);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const { reviewId, replyText, deleteReply, action, rating, comment } = body;
    if (typeof reviewId !== 'string' || !isValidObjectId(reviewId)) {
      return NextResponse.json({ error: 'Valid review ID is required' }, { status: 400 });
    }

    await dbConnect();
    const doc = (await config.model.findById(id)) as ReviewParentDoc | null;
    if (!doc) {
      return NextResponse.json({ error: config.notFoundLabel }, { status: 404 });
    }

    const reviewIndex = doc.platform_reviews.findIndex(
      (r) => r._id && r._id.toString() === reviewId
    );
    if (reviewIndex === -1) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const isOwner = isOwnerOrAdmin(user, {
      ownerId: doc.owner_user_id,
      ownerEmail: doc.email,
    });

    // SCENARIO 1A: Owner/Admin deleting reply
    if (deleteReply === true || action === 'deleteReply') {
      if (!isOwner) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      doc.platform_reviews[reviewIndex].reply = undefined;
      await doc.save();
      const plainReview = JSON.parse(JSON.stringify(doc.platform_reviews[reviewIndex]));
      delete plainReview.reply;
      return NextResponse.json({
        message: 'Reply deleted',
        review: plainReview,
      });
    }

    // SCENARIO 1B: Owner/Admin creating or updating reply
    if (replyText !== undefined) {
      if (!isOwner) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const validatedReply = validateReplyInput(replyText);
      if (!validatedReply.ok) {
        return NextResponse.json({ error: validatedReply.error }, { status: 400 });
      }

      const hadReplyText = Boolean(doc.platform_reviews[reviewIndex].reply?.text?.trim());
      const existingCreatedAt = hadReplyText ? doc.platform_reviews[reviewIndex].reply?.createdAt : undefined;
      doc.platform_reviews[reviewIndex].reply = {
        text: validatedReply.replyText,
        createdAt: existingCreatedAt || new Date(),
      };
      await doc.save();
      return NextResponse.json({
        message: hadReplyText ? 'Reply updated' : 'Reply added',
        review: doc.platform_reviews[reviewIndex],
      });
    }

    // SCENARIO 2: Author editing own review
    if (rating !== undefined || comment !== undefined) {
      const targetReview = doc.platform_reviews[reviewIndex];
      if (!targetReview.userId || targetReview.userId.toString() !== String(user.id)) {
        return NextResponse.json({ error: 'You can only edit your own review' }, { status: 403 });
      }

      const validatedReview = validateReviewInput(rating, comment);
      if (!validatedReview.ok) {
        return NextResponse.json({ error: validatedReview.error }, { status: 400 });
      }

      doc.platform_reviews[reviewIndex].rating = validatedReview.rating;
      doc.platform_reviews[reviewIndex].comment = validatedReview.comment;

      const stats = computeReviewStats(doc.platform_reviews);
      doc.platform_rating = stats.platform_rating;
      doc.platform_reviews_count = stats.platform_reviews_count;

      await doc.save();
      return NextResponse.json({
        message: 'Review updated',
        review: doc.platform_reviews[reviewIndex],
        stats,
      });
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  } catch (error) {
    console.error(`Error updating ${config.entityType} review:`, (error as Error).message);
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}

export async function handleDeleteReview(
  req: Request,
  id: string,
  config: ReviewEntityConfig
): Promise<NextResponse> {
  try {
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: `Invalid ${config.entityType} ID` }, { status: 400 });
    }

    const auth = await requireAuth({ checkSuspension: true });
    if (auth.error) return auth.error;
    const { user } = auth;

    if (!user.id || !isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actorKey = `${user.id}:${getRequestClientIp(req)}`;
    const rate = await checkSharedRateLimitWithMeta(
      `review-delete:${config.entityType}:${actorKey}`,
      15,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many delete requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await parseJsonSafe(req);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const { reviewId } = body;
    if (typeof reviewId !== 'string' || !isValidObjectId(reviewId)) {
      return NextResponse.json({ error: 'Valid Review ID is required' }, { status: 400 });
    }

    await dbConnect();
    const doc = (await config.model.findById(id)) as ReviewParentDoc | null;
    if (!doc) {
      return NextResponse.json({ error: config.notFoundLabel }, { status: 404 });
    }

    const targetReview = doc.platform_reviews.find(
      (r) => r._id && r._id.toString() === reviewId
    );
    if (!targetReview) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const canModerate = isOwnerOrAdmin(user, {
      ownerId: doc.owner_user_id,
      ownerEmail: doc.email,
    });
    const isAuthor = Boolean(targetReview.userId && targetReview.userId.toString() === String(user.id));

    if (!canModerate && !isAuthor) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const reviewObjectId = new mongoose.Types.ObjectId(reviewId);
    const updatedDoc = (await config.model.findOneAndUpdate(
      { _id: id },
      { $pull: { platform_reviews: { _id: reviewObjectId } } },
      { new: true }
    )) as ReviewParentDoc | null;

    const stats = updatedDoc
      ? computeReviewStats(updatedDoc.platform_reviews)
      : { platform_rating: 0, platform_reviews_count: 0 };

    if (updatedDoc) {
      await config.model.findByIdAndUpdate(id, {
        platform_rating: stats.platform_rating,
        platform_reviews_count: stats.platform_reviews_count,
      });
    }

    return NextResponse.json({
      message: 'Review deleted',
      stats,
    });
  } catch (error) {
    console.error(`Error deleting ${config.entityType} review:`, (error as Error).message);
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}
