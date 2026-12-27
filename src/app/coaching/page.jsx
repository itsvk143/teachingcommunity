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
        const coachingQuery = Coaching.find(query).sort({ createdAt: -1 }).limit(1000);
        if (!viewer.isAuthenticated) {
            coachingQuery.select(
                '_id slug name instituteName brand_name city state location address_line1 country logo_url logoUrl description_short description website_url website exam_types courses_offered phone_primary phone contact_visibility is_approved createdAt'
            );
        }
        const coachings = await coachingQuery.lean();

        initialCoachings = coachings.map((c) => sanitizeCoachingRecord(c, viewer));
    } catch (error) {
        console.error("Failed to fetch coaching data on server:", error);
    }

    return <CoachingClient initialCoachings={initialCoachings} />;
}
