import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import { getServerSession, type AuthOptions } from 'next-auth';
import { authOptions } from '@/lib/auth';
import mongoose, { isValidObjectId } from 'mongoose';
import { checkUserSuspension } from '@/lib/security';

// POST: Add a new review
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }
    const session = await getServerSession(authOptions as AuthOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension((session.user as { id?: string }).id, session.user?.email);
    if (suspension.suspended) {
      return NextResponse.json({ error: suspension.message || 'Account suspended' }, { status: 403 });
    }

    const { rating, comment } = await req.json();
    const numRating = Number(rating);

    if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5 || typeof comment !== 'string' || !comment.trim()) {
      return NextResponse.json({ error: 'Valid rating (1-5) and comment are required' }, { status: 400 });
    }

    // Check if user already reviewed
    const existingReview = await Coaching.findOne({
      _id: id,
      'platform_reviews.userId': new mongoose.Types.ObjectId((session.user as { id: string }).id)
    });

    if (existingReview) {
      return NextResponse.json({ error: 'You have already reviewed this institute' }, { status: 400 });
    }

    // Determine Review Category based on User Role
    const userRole = (session.user as { role?: string })?.role || 'student';
    let reviewCategory = 'general';
    if (['teacher', 'non-teacher'].includes(userRole)) {
      reviewCategory = 'staff';
    }

    const review = {
      userId: new mongoose.Types.ObjectId((session.user as { id: string }).id),
      userName: session.user?.name,
      rating: numRating,
      comment: comment.trim(),
      review_category: reviewCategory,
      createdAt: new Date(),
    };

    const coaching = await Coaching.findByIdAndUpdate(
      id,
      {
        $push: { platform_reviews: review },
        $inc: { platform_reviews_count: 1 },
      },
      { new: true }
    );

    if (!coaching) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    // Recalculate average rating and review count using canonical CoachingSchema fields
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const totalRating = coaching.platform_reviews.reduce((acc: number, r: any) => acc + r.rating, 0);
    const reviewCount = coaching.platform_reviews.length;
    const avgRating = reviewCount > 0 ? totalRating / reviewCount : 0;

    await Coaching.findByIdAndUpdate(id, {
      platform_rating: avgRating,
      platform_reviews_count: reviewCount,
    });

    return NextResponse.json({ message: 'Review added', review });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// PATCH: Reply to a review (Owner Only) OR Edit a review (Author Only)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }
    const session = await getServerSession(authOptions as AuthOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension((session.user as { id?: string }).id, session.user?.email);
    if (suspension.suspended) {
      return NextResponse.json({ error: suspension.message || 'Account suspended' }, { status: 403 });
    }
    const coaching = await Coaching.findById(id);

    if (!coaching) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    const body = await req.json();
    const { reviewId, replyText, rating, comment } = body;

    // SCENARIO 1: Owner Replying
    if (replyText !== undefined) {
      // Authorization: Owner or Admin
      const isOwner = coaching.email === session.user?.email || coaching.owner_user_id === (session.user as { id: string }).id;
      const isAdmin = (session.user as { role?: string })?.role === 'admin';

      if (!isOwner && !isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reviewIndex = coaching.platform_reviews.findIndex((r: any) => r._id.toString() === reviewId);
      if (reviewIndex === -1) return NextResponse.json({ error: 'Review not found' }, { status: 404 });

      coaching.platform_reviews[reviewIndex].reply = {
        text: replyText,
        createdAt: new Date()
      };

      await coaching.save();
      return NextResponse.json({ message: 'Reply added', review: coaching.platform_reviews[reviewIndex] });
    }

    // SCENARIO 2: User Editing Review
    if (rating !== undefined && comment !== undefined) {
      const numRating = Number(rating);
      if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5 || typeof comment !== 'string' || !comment.trim()) {
        return NextResponse.json({ error: 'Valid rating (1-5) and comment are required' }, { status: 400 });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reviewIndex = coaching.platform_reviews.findIndex((r: any) => r._id.toString() === reviewId);
      if (reviewIndex === -1) return NextResponse.json({ error: 'Review not found' }, { status: 404 });

      const review = coaching.platform_reviews[reviewIndex];

      // Authorization: Must be the author
      if (review.userId.toString() !== (session.user as { id: string }).id) {
        return NextResponse.json({ error: 'You can only edit your own review' }, { status: 403 });
      }

      // Update fields
      coaching.platform_reviews[reviewIndex].rating = numRating;
      coaching.platform_reviews[reviewIndex].comment = comment.trim();

      // Recalculate Average Rating & Count
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const totalRating = coaching.platform_reviews.reduce((acc: number, r: any) => acc + r.rating, 0);
      const reviewCount = coaching.platform_reviews.length;
      coaching.platform_rating = reviewCount > 0 ? totalRating / reviewCount : 0;
      coaching.platform_reviews_count = reviewCount;

      await coaching.save();
      return NextResponse.json({ message: 'Review updated', review: coaching.platform_reviews[reviewIndex] });
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// DELETE: Remove a review (Owner/Admin Only)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }
    const session = await getServerSession(authOptions as AuthOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await dbConnect();
    const coaching = await Coaching.findById(id);

    if (!coaching) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    // Authorize: Owner or Admin
    const isOwner = coaching.email === session.user?.email || coaching.owner_user_id === (session.user as { id: string }).id;
    const isAdmin = (session.user as { role?: string })?.role === 'admin';

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { reviewId } = await req.json();

    if (!reviewId || !isValidObjectId(reviewId)) {
      return NextResponse.json({ error: 'Valid Review ID is required' }, { status: 400 });
    }

    // Remove review
    await Coaching.findByIdAndUpdate(id, {
      $pull: { platform_reviews: { _id: reviewId } },
    });

    const updatedCoaching = await Coaching.findById(id);
    if (updatedCoaching) {
      const reviewCount = updatedCoaching.platform_reviews.length;
      if (reviewCount > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const totalRating = updatedCoaching.platform_reviews.reduce((acc: number, r: any) => acc + r.rating, 0);
        updatedCoaching.platform_rating = totalRating / reviewCount;
      } else {
        updatedCoaching.platform_rating = 0;
      }
      updatedCoaching.platform_reviews_count = reviewCount;
      await updatedCoaching.save();
    }

    return NextResponse.json({ message: 'Review deleted' });

  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
