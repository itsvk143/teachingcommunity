import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import TeachersPublicClient from './TeachersPublicClient';
import { getViewerAccess, sanitizeTeacherListItem } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Teacher Directory',
    description: 'Manage and view all registered educators.',
};

export default async function TeachersListRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    let initialTeachers = [];
    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        // Fetch top 1000 teachers; project card fields for unauthenticated directory visitors to cut payload size
        const query = Teacher.find({}).sort({ sequence: 1, createdAt: 1 }).limit(1000);
        if (!viewer.isAuthenticated) {
            query.select(
                '_id unique_id slug name designation subject categories category experience country city state exams photoUrl currentInstitute currentlyWorkingIn languages isVerified sequence contactVisibility'
            );
        }
        const teachers = await query.lean();

        initialTeachers = teachers.map((t) => sanitizeTeacherListItem(t, viewer));
    } catch (error) {
        console.error("Failed to fetch teachers on server:", error);
    }

    return <TeachersPublicClient initialTeachers={initialTeachers} initialPageParam={initialPageParam} />;
}
