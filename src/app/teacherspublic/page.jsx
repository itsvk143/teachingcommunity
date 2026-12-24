import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import TeachersPublicClient from './TeachersPublicClient';
import { getViewerAccess, sanitizeTeacherListItem } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Teacher Directory',
    description: 'Manage and view all registered educators.',
};

export default async function TeachersListRoot() {
    let initialTeachers = [];
    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        // Fetch top 1000 teachers and sanitize fields server-side before passing to client
        const teachers = await Teacher.find({})
            .sort({ sequence: 1, createdAt: 1 })
            .limit(1000)
            .lean();

        initialTeachers = teachers.map((t) => sanitizeTeacherListItem(t, viewer));
    } catch (error) {
        console.error("Failed to fetch teachers on server:", error);
    }

    return <TeachersPublicClient initialTeachers={initialTeachers} />;
}
