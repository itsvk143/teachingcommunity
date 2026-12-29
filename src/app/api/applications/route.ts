import { after, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getServerSession, type AuthOptions } from 'next-auth';
import dbConnect from '@/lib/dbConnect';
import Application from '@/model/Application';
import Vacancy from '@/model/Vacancy';
import { authOptions } from '@/lib/auth';
import { parsePagination, requireAuth } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { createNotificationSafe } from '@/lib/notifications';

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions as AuthOptions);
        const user = session?.user as { id: string; email: string; role: string } | undefined;

        if (!user || !user.id) {
            return NextResponse.json(
                { message: 'Unauthorized. Please log in.' },
                { status: 401 }
            );
        }

        await dbConnect();

        if (!mongoose.isValidObjectId(user.id)) {
            return NextResponse.json([]);
        }

        const { searchParams } = new URL(req.url);
        const { page, limit, skip } = parsePagination(searchParams, 50, 100);
        const filter = { userId: user.id };

        const [applications, total] = await Promise.all([
            Application.find(filter)
                .populate('vacancyId')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Application.countDocuments(filter),
        ]);

        const pages = Math.max(1, Math.ceil(total / limit));
        if (searchParams.get('paginated') === '1') {
            return NextResponse.json({
                applications,
                pagination: { total, page, limit, pages },
            });
        }

        return NextResponse.json(applications, {
            headers: {
                'X-Total-Count': String(total),
                'X-Page': String(page),
                'X-Total-Pages': String(pages),
                'X-Limit': String(limit),
            },
        });
    } catch (error) {
        console.error('Error fetching applications:', error);
        return NextResponse.json(
            { message: 'Internal Server Error' },
            { status: 500 }
        );
    }
}

export async function POST(req: Request) {
    try {
        const { user, error } = await requireAuth({ checkSuspension: true });
        if (error) return error;

        const clientIp = getRequestClientIp(req);
        const rate = await checkSharedRateLimitWithMeta(
            `apply:${user.id}:${clientIp}`,
            30,
            60 * 60_000
        );
        if (!rate.allowed) {
            return NextResponse.json(
                { message: 'Too many applications submitted. Please try again later.' },
                { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
            );
        }

        const { vacancyId } = await req.json();

        if (!vacancyId || !mongoose.isValidObjectId(vacancyId)) {
            return NextResponse.json(
                { message: 'Valid Vacancy ID is required' },
                { status: 400 }
            );
        }

        await dbConnect();

        // Check if vacancy exists and is published
        const vacancy = await Vacancy.findById(vacancyId);
        if (!vacancy || vacancy.isApproved === false) {
            return NextResponse.json(
                { message: 'Vacancy not found' },
                { status: 404 }
            );
        }

        // Check if already applied
        const existingApplication = await Application.findOne({
            vacancyId,
            userId: user.id,
        });

        if (existingApplication) {
            return NextResponse.json(
                { message: 'You have already applied for this vacancy.' },
                { status: 409 } // Conflict
            );
        }

        // Create Application
        const application = await Application.create({
            vacancyId,
            userId: user.id,
        });

        if (vacancy.postedBy && String(vacancy.postedBy) !== String(user.id)) {
            const posterId = String(vacancy.postedBy);
            const applicantName = user.name || 'An educator';
            const jobTitle = vacancy.jobTitle || 'your vacancy';
            after(async () => {
                await createNotificationSafe({
                    userId: posterId,
                    type: 'application_received',
                    title: 'New Application Received',
                    body: `${applicantName} applied for ${jobTitle}.`,
                    href: `/vacancies/${vacancyId}/applicants`,
                });
            });
        }

        return NextResponse.json(
            { message: 'Application submitted successfully', application },
            { status: 201 }
        );
    } catch (error) {
        console.error('Error submitting application:', error);
        return NextResponse.json(
            { message: 'Internal Server Error' },
            { status: 500 }
        );
    }
}
