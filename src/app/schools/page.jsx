import dbConnect from '@/lib/dbConnect';
import School from '@/model/School';
import SchoolsClient from './SchoolsClient';
import { getViewerAccess, sanitizeSchoolRecord } from '@/lib/privacy';
import { buildSchoolDirectoryQuery } from '@/lib/directoryQueries';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Partner Schools',
    description: 'Find the best schools in your area',
};

const ITEMS_PER_PAGE = 9;

export default async function SchoolsListRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    let initialSchools = [];
    let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };
    let initialFilters = { name: '', state: '', city: '', board: '', medium: '' };

    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const built = buildSchoolDirectoryQuery(resolvedSearchParams, viewer.isAdmin);
        initialFilters = built.filters;

        const total = await School.countDocuments(built.query);
        const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
        const parsedPage = Number(initialPageParam);
        const resolvedPage =
            Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
                ? parsedPage
                : 1;
        const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

        const schoolQuery = School.find(built.query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(ITEMS_PER_PAGE);

        if (!viewer.isAuthenticated) {
            schoolQuery.select(
                '_id slug unique_id name tagline school_type board medium category school_code address_line1 city state logo_url contact_visibility is_approved createdAt'
            );
        }

        const schools = await schoolQuery.lean();
        initialSchools = JSON.parse(
            JSON.stringify(schools.map((s) => sanitizeSchoolRecord(s, viewer)))
        );
        initialPagination = {
            total,
            page: resolvedPage,
            limit: ITEMS_PER_PAGE,
            pages: totalPages,
        };
    } catch (error) {
        console.error('Failed to fetch schools on server:', error);
    }

    return (
        <SchoolsClient
            initialSchools={initialSchools}
            initialPagination={initialPagination}
            initialFilters={initialFilters}
        />
    );
}
