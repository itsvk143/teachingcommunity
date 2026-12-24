import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getServerSession, type AuthOptions } from 'next-auth';
import dbConnect from '@/lib/dbConnect';
import Application from '@/model/Application';
// User model import removed
import Teacher from '@/model/Teacher'; // Ensure Teacher model is registered
import { authOptions } from '@/lib/auth';

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    try {
        const session = await getServerSession(authOptions as AuthOptions);

        const user = session?.user as { role: string; email: string; id: string } | undefined;

        const { id: vacancyId } = params;
        if (!mongoose.isValidObjectId(vacancyId)) {
            return NextResponse.json({ message: 'Invalid vacancy ID' }, { status: 400 });
        }

        await dbConnect();

        // Need the vacancy to check ownership
        const Vacancy = mongoose.models.Vacancy || (await import('@/model/Vacancy')).default;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const vacancy = (await Vacancy.findById(vacancyId).lean()) as any;
        if (!vacancy) {
            return NextResponse.json({ message: 'Vacancy not found' }, { status: 404 });
        }

        const isOwner = user && vacancy.postedBy === user.id;
        const isAdminOrHr = user && (user.role === 'admin' || user.role === 'hr');

        if (!isOwner && !isAdminOrHr) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 403 }
            );
        }

        // Fetch applications and populate User details
        const applications = await Application.find({ vacancyId })
            .populate('userId', 'name email role')
            .lean();

        // Enhance with Teacher/Profile details
        const enhancedApplications = await Promise.all(
            applications.map(async (app) => {
                if (!app.userId || !app.userId.email) return app;

                // Try to find Teacher profile by email
                // We use lean() for performance
                const teacherProfile = await Teacher.findOne({ email: app.userId.email })
                    .select('name phone currentlyWorkingIn maxQualification city state resumeLink')
                    .lean();

                return {
                    ...app,
                    profile: teacherProfile || null, // If no teacher profile, it will be null
                };
            })
        );

        return NextResponse.json(enhancedApplications, { status: 200 });
    } catch (error) {
        console.error('Error fetching applicants:', error);
        return NextResponse.json(
            { message: 'Internal Server Error' },
            { status: 500 }
        );
    }
}
