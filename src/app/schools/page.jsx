import dbConnect from '@/lib/dbConnect';
import School from '@/model/School';
import SchoolsClient from './SchoolsClient';
import { getViewerAccess, sanitizeSchoolRecord } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Partner Schools',
    description: 'Find the best schools in your area',
};

export default async function SchoolsListRoot() {
    let initialSchools = [];
    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const query = viewer.isAdmin ? {} : { is_approved: { $ne: false } };
        const schoolQuery = School.find(query).sort({ createdAt: -1 }).limit(1000);
        if (!viewer.isAuthenticated) {
            schoolQuery.select(
                '_id slug unique_id name tagline school_type board medium category school_code address_line1 city state logo_url contact_visibility is_approved createdAt'
            );
        }
        const schools = await schoolQuery.lean();

        initialSchools = schools.map((s) => sanitizeSchoolRecord(s, viewer));
    } catch (error) {
        console.error("Failed to fetch schools on server:", error);
    }

    return <SchoolsClient initialSchools={initialSchools} />;
}
