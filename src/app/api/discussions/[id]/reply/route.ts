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
    { params }: { params: Promise<{ id: string }> } // Await params in Next 15
) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);

        if (!session?.user) {
            return NextResponse.json(
                { error: 'Unauthorized: Please log in to reply.' },
                { status: 401 }
            );
        }

        const { role, id: userId, email, name } = session.user as { role: string; id: string; email: string; name: string };
        if (!role || role === 'user') {
            return NextResponse.json(
                { error: 'Unauthorized: Complete profile registration before replying.' },
                { status: 403 }
            );
        }

        const { id } = await params;
        if (!isValidObjectId(id)) {
            return NextResponse.json({ error: 'Invalid discussion ID' }, { status: 400 });
        }

        await dbConnect();
        const body = await req.json();

        const content = typeof body?.content === 'string' ? body.content.trim() : '';
        if (!content) {
            return NextResponse.json(
                { error: 'Reply content is required.' },
                { status: 400 }
            );
        }

        const suspension = await checkUserSuspension(userId, email);
        if (suspension.suspended) {
            return NextResponse.json(
                { error: suspension.message || 'Your account is suspended from participating in discussions.' },
                { status: 403 }
            );
        }

        const existingThread = (await Discussion.findById(id).select('category').lean()) as { category?: string } | null;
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

        const newReply = {
            content,
            authorId: userId,
            authorEmail: email,
            authorName: name || 'Anonymous',
            authorRole: role,
            createdAt: new Date()
        };

        const updatedDiscussion = await Discussion.findByIdAndUpdate(
            id,
            {
                $push: { replies: newReply },
                $set: { updatedAt: new Date() }
            },
            { new: true, runValidators: true }
        );

        if (!updatedDiscussion) {
            return NextResponse.json(
                { error: 'Discussion thread not found.' },
                { status: 404 }
            );
        }

        const savedReply = updatedDiscussion.replies[updatedDiscussion.replies.length - 1] || newReply;
        return NextResponse.json(savedReply, { status: 201 });
    } catch (error) {
        console.error("Add Reply Error:", error);
        return NextResponse.json(
            { error: 'Failed to add reply' },
            { status: 500 }
        );
    }
}
