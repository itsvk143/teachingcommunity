import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { getServerSession, type AuthOptions } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { checkUserSuspension } from '@/lib/security';
import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);

        if (!session?.user) {
            return NextResponse.json(
                { error: 'Unauthorized: Please log in to vote.' },
                { status: 401 }
            );
        }

        const { id: userId, role, email } = session.user as { id: string; role?: string; email?: string };
        if (!role || role === 'user') {
            return NextResponse.json(
                { error: 'Unauthorized: Complete profile registration to vote.' },
                { status: 403 }
            );
        }

        await dbConnect();
        const unwrappedParams = await params;
        const { id } = unwrappedParams;
        if (!isValidObjectId(id)) {
            return NextResponse.json({ error: 'Invalid discussion ID' }, { status: 400 });
        }
        const body = await req.json();
        const { action } = body; // 'upvote' or 'downvote'

        if (action !== 'upvote' && action !== 'downvote') {
            return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        const suspension = await checkUserSuspension(userId, email);
        if (suspension.suspended) {
            return NextResponse.json(
                { error: suspension.message || 'Your account is suspended from participating in discussions.' },
                { status: 403 }
            );
        }

        const discussion = await Discussion.findById(id);

        if (!discussion) {
            return NextResponse.json({ error: 'Discussion not found' }, { status: 404 });
        }

        if (!canRoleAccessDiscussionCategory(role, discussion.category)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const hasUpvoted = discussion.upvotes.includes(userId);
        const hasDownvoted = discussion.downvotes.includes(userId);

        if (action === 'upvote') {
            if (hasUpvoted) {
                // Toggle off
                discussion.upvotes = discussion.upvotes.filter(u => u !== userId);
            } else {
                // Add upvote, remove downvote if exists
                discussion.upvotes.push(userId);
                if (hasDownvoted) {
                    discussion.downvotes = discussion.downvotes.filter(u => u !== userId);
                }
            }
        } else if (action === 'downvote') {
            if (hasDownvoted) {
                // Toggle off
                discussion.downvotes = discussion.downvotes.filter(u => u !== userId);
            } else {
                // Add downvote, remove upvote if exists
                discussion.downvotes.push(userId);
                if (hasUpvoted) {
                    discussion.upvotes = discussion.upvotes.filter(u => u !== userId);
                }
            }
        }

        await discussion.save();

        return NextResponse.json({
            message: 'Vote recorded',
            upvotes: discussion.upvotes,
            downvotes: discussion.downvotes
        });

    } catch (error) {
        console.error("Vote Discussion Error:", error);
        return NextResponse.json(
            { error: 'Failed to record vote' },
            { status: 500 }
        );
    }
}
