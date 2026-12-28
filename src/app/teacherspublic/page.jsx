import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import TeachersPublicClient from './TeachersPublicClient';
import { getViewerAccess, sanitizeTeacherListItem } from '@/lib/privacy';
import { buildTeacherDirectoryQuery } from '@/lib/directoryQueries';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Teacher Directory',
    description: 'Manage and view all registered educators.',
};

const ITEMS_PER_PAGE = 20;

export default async function TeachersListRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    let initialTeachers = [];
    let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };
    let initialFilters = {};
    let canUseSalaryFilter = false;
    let canShortlist = false;

    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        canUseSalaryFilter = Boolean(viewer.isAdmin || viewer.isAuthorizedRecruiter);
        canShortlist = canUseSalaryFilter;

        const built = buildTeacherDirectoryQuery(resolvedSearchParams, {
            allowSalaryFilter: canUseSalaryFilter,
        });
        initialFilters = built.filters;

        const total = await Teacher.countDocuments(built.query);
        const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

        const parsedPage = Number(initialPageParam);
        const resolvedPage =
            Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
                ? parsedPage
                : 1;
        const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

        const dbQuery = Teacher.find(built.query)
            .sort({ sequence: 1, createdAt: 1 })
            .skip(skip)
            .limit(ITEMS_PER_PAGE);

        if (!viewer.isAuthenticated) {
            dbQuery.select(
                '_id unique_id slug name designation subject categories category experience country city state preferedState boards exams photoUrl currentInstitute currentlyWorkingIn languages isVerified isImmediateAvailable noticePeriod resumeLink sequence contactVisibility'
            );
        }

        const teachers = await dbQuery.lean();
        initialTeachers = JSON.parse(
            JSON.stringify(teachers.map((t) => sanitizeTeacherListItem(t, viewer)))
        );
        initialPagination = {
            total,
            page: resolvedPage,
            limit: ITEMS_PER_PAGE,
            pages: totalPages,
        };
    } catch (error) {
        console.error('Failed to fetch teachers on server:', error);
    }

    return (
        <TeachersPublicClient
            initialTeachers={initialTeachers}
            initialPageParam={initialPageParam}
            initialPagination={initialPagination}
            initialFilters={initialFilters}
            canUseSalaryFilter={canUseSalaryFilter}
            canShortlist={canShortlist}
        />
    );
}
