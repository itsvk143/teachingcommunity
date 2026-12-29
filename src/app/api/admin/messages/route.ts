import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Message from '@/model/Message';
import { getServerSession, type AuthOptions } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { parsePagination } from '@/lib/security';

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);

        // Strictly protect this route for Admins only
        if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
            return NextResponse.json(
                { error: 'Unauthorized: Admin access required.' },
                { status: 403 }
            );
        }

        await dbConnect();

        const { searchParams } = new URL(req.url);
        const { page, limit, skip } = parsePagination(searchParams, 100, 200);

        // Fetch bounded messages page, sorted by newest first
        const [messages, total] = await Promise.all([
            Message.find()
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Message.countDocuments(),
        ]);

        const pages = Math.max(1, Math.ceil(total / limit));
        if (searchParams.get('paginated') === '1') {
            return NextResponse.json({
                messages,
                pagination: { total, page, limit, pages },
            });
        }

        return NextResponse.json(messages, {
            headers: {
                'X-Total-Count': String(total),
                'X-Page': String(page),
                'X-Total-Pages': String(pages),
                'X-Limit': String(limit),
            },
        });
    } catch (error) {
        console.error("Admin Fetch Messages Error:", error);
        return NextResponse.json(
            { error: 'Failed to fetch all messages' },
            { status: 500 }
        );
    }
}
