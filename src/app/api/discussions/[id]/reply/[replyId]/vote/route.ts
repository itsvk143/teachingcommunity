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
    { params }: { params: Promise<{ id: string; replyId: string }> }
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
        const { id, replyId } = unwrappedParams;
        if (!isValidObjectId(id) || !isValidObjectId(replyId)) {
            return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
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

        // Fetch the discussion first to find the specific reply
        const discussion = await Discussion.findById(id);

        if (!discussion) {
            return NextResponse.json({ error: 'Discussion not found' }, { status: 404 });
        }

        if (!canRoleAccessDiscussionCategory(role, discussion.category)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Find the reply inside the replies array
        const reply = discussion.replies.id(replyId);

        if (!reply) {
            return NextResponse.json({ error: 'Reply not found' }, { status: 404 });
        }

        const hasUpvoted = reply.upvotes.includes(userId);
        const hasDownvoted = reply.downvotes.includes(userId);

        if (action === 'upvote') {
            if (hasUpvoted) {
                // Toggle off
                reply.upvotes = reply.upvotes.filter(u => u !== userId);
            } else {
                // Add upvote, remove downvote if exists
                reply.upvotes.push(userId);
                if (hasDownvoted) {
                    reply.downvotes = reply.downvotes.filter(u => u !== userId);
                }
            }
        } else if (action === 'downvote') {
            if (hasDownvoted) {
                // Toggle off
                reply.downvotes = reply.downvotes.filter(u => u !== userId);
            } else {
                // Add downvote, remove upvote if exists
                reply.downvotes.push(userId);
                if (hasUpvoted) {
                    reply.upvotes = reply.upvotes.filter(u => u !== userId);
                }
            }
        }

        // Save the outer discussion document, which saves the nested subdocument changes
        await discussion.save();

        return NextResponse.json({
            message: 'Vote recorded',
            upvotes: reply.upvotes,
            downvotes: reply.downvotes
        });

    } catch (error) {
        console.error("Vote Reply Error:", error);
        return NextResponse.json(
            { error: 'Failed to record vote' },
            { status: 500 }
        );
    }
}
