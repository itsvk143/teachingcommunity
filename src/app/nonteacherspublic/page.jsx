import dbConnect from '@/lib/dbConnect';
import NonTeacher from '@/model/NonTeacher';
import NonTeachersClient from './NonTeachersClient';
import { getViewerAccess, sanitizeNonTeacherListItem } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Non-Teaching Staff Directory',
    description: 'Connect with qualified administrative, technical, and support professionals.',
};

export default async function NonTeachersListRoot() {
    let initialStaff = [];
    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const query = NonTeacher.find({}).sort({ createdAt: -1 }).limit(1000);
        if (!viewer.isAuthenticated) {
            query.select(
                '_id unique_id slug name jobRole categories category experience city state country photoUrl currentInstitute contactVisibility'
            );
        }
        const staff = await query.lean();

        initialStaff = staff.map((s) => sanitizeNonTeacherListItem(s, viewer));
    } catch (error) {
        console.error("Failed to fetch non-teaching staff on server:", error);
    }

    return <NonTeachersClient initialStaff={initialStaff} />;
}
