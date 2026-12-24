import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import CoachingClient from './CoachingClient';
import { getViewerAccess, sanitizeCoachingRecord } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Coaching & HR Directory',
    description: 'Find the best institutes, courses, and career opportunities.',
};

export default async function CoachingDirectoryRoot() {
    let initialCoachings = [];
    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const query = viewer.isAdmin ? {} : { is_approved: { $ne: false } };
        const coachings = await Coaching.find(query)
            .sort({ createdAt: -1 })
            .limit(1000)
            .lean();

        initialCoachings = coachings.map((c) => sanitizeCoachingRecord(c, viewer));
    } catch (error) {
        console.error("Failed to fetch coaching data on server:", error);
    }

    return <CoachingClient initialCoachings={initialCoachings} />;
}
