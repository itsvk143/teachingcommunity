import dbConnect from '@/lib/dbConnect';
import NonTeacher from '@/model/NonTeacher';
import NonTeachersClient from './NonTeachersClient';
import { getViewerAccess, sanitizeNonTeacherListItem } from '@/lib/privacy';
import { buildNonTeacherDirectoryQuery } from '@/lib/directoryQueries';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Non-Teaching Staff Directory',
    description: 'Connect with qualified administrative, technical, and support professionals.',
};

const ITEMS_PER_PAGE = 20;

export default async function NonTeachersListRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    const { query: filterQuery, filters: initialFilters } = buildNonTeacherDirectoryQuery(resolvedSearchParams);

    let initialStaff = [];
    let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };

    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const total = await NonTeacher.countDocuments(filterQuery);
        const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
        const parsedPage = Number(initialPageParam);
        const resolvedPage =
            Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
                ? parsedPage
                : 1;
        const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

        const dbQuery = NonTeacher.find(filterQuery)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(ITEMS_PER_PAGE);

        if (!viewer.isAuthenticated) {
            dbQuery.select(
                '_id unique_id slug name jobRole categories category experience city state country photoUrl currentInstitute contactVisibility'
            );
        }

        const staff = await dbQuery.lean();
        initialStaff = JSON.parse(
            JSON.stringify(staff.map((s) => sanitizeNonTeacherListItem(s, viewer)))
        );
        initialPagination = {
            total,
            page: resolvedPage,
            limit: ITEMS_PER_PAGE,
            pages: totalPages,
        };
    } catch (error) {
        console.error('Failed to fetch non-teaching staff on server:', error);
    }

    return (
        <NonTeachersClient
            initialStaff={initialStaff}
            initialPagination={initialPagination}
            initialFilters={initialFilters}
        />
    );
}
