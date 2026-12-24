import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { getServerSession, type AuthOptions } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { checkUserSuspension } from '@/lib/security';
import {
    canRoleAccessDiscussionCategory,
    getAllowedDiscussionCategories,
    isValidDiscussionCategory,
} from '@/lib/discussionCategories';

// GET all discussions
export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);
        const userRole = (session?.user as { role?: string })?.role;
        const isUnregistered = !session || !userRole || userRole === 'user';

        if (isUnregistered) {
            return NextResponse.json(
                { error: 'Unauthorized: Complete registration to view discussions.' },
                { status: 403 }
            );
        }

        await dbConnect();

        const { searchParams } = new URL(req.url);
        const requestedCategory = searchParams.get('category');

        const query: Record<string, unknown> = {};

        if (userRole !== 'admin') {
            const allowed = getAllowedDiscussionCategories(userRole);
            if (requestedCategory && requestedCategory !== 'All') {
                if (allowed.includes(requestedCategory)) {
                    query.category = requestedCategory;
                } else {
                    query.category = { $in: allowed };
                }
            } else {
                query.category = { $in: allowed };
            }
        } else if (requestedCategory && requestedCategory !== 'All') {
            query.category = requestedCategory;
        }

        const discussions = await Discussion.find(query)
            .sort({ createdAt: -1 })
            .lean();

        const mapped = discussions.map((d) => {
            const dRecord = { ...(d as Record<string, unknown>) };
            const replyCount = Array.isArray(dRecord.replies) ? dRecord.replies.length : 0;
            delete dRecord.replies;
            return {
                ...dRecord,
                replyCount,
            };
        });

        return NextResponse.json(mapped);
    } catch (error) {
        console.error("Fetch Discussions Error:", error);
        return NextResponse.json(
            { error: 'Failed to fetch discussions' },
            { status: 500 }
        );
    }
}

// POST a new discussion
export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);

        if (!session?.user) {
            return NextResponse.json(
                { error: 'Unauthorized: Please log in to post a discussion.' },
                { status: 401 }
            );
        }

        const { role, id, email, name } = session.user as { role: string; id: string; email: string; name: string };
        if (!role || role === 'user') {
            return NextResponse.json(
                { error: 'Unauthorized: Complete profile registration before creating discussions.' },
                { status: 403 }
            );
        }

        await dbConnect();
        const body = await req.json();

        const title = typeof body?.title === 'string' ? body.title.trim() : '';
        const content = typeof body?.content === 'string' ? body.content.trim() : '';
        const category = typeof body?.category === 'string' ? body.category.trim() : '';

        if (!title || !content || !category) {
            return NextResponse.json(
                { error: 'Title, content, and category are required.' },
                { status: 400 }
            );
        }

        if (!isValidDiscussionCategory(category)) {
            return NextResponse.json(
                { error: 'Invalid discussion category.' },
                { status: 400 }
            );
        }

        if (!canRoleAccessDiscussionCategory(role, category)) {
            return NextResponse.json(
                { error: 'Forbidden: Your account role cannot post in this category.' },
                { status: 403 }
            );
        }

        const suspension = await checkUserSuspension(id, email);
        if (suspension.suspended) {
            return NextResponse.json(
                { error: suspension.message || 'Your account is suspended from participating in discussions.' },
                { status: 403 }
            );
        }

        const newDiscussion = await Discussion.create({
            title,
            content,
            category,
            authorId: id,
            authorEmail: email,
            authorName: name || 'Anonymous',
            authorRole: role,
            replies: []
        });

        return NextResponse.json(newDiscussion, { status: 201 });
    } catch (error) {
        console.error("Create Discussion Error:", error);
        return NextResponse.json(
            { error: 'Failed to create discussion' },
            { status: 500 }
        );
    }
}
