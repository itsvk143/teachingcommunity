import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import CoachingClient from './CoachingClient';
import { getViewerAccess, sanitizeCoachingRecord } from '@/lib/privacy';
import { buildCoachingDirectoryQuery } from '@/lib/directoryQueries';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Coaching & HR Directory',
    description: 'Find the best institutes, courses, and career opportunities.',
};

const ITEMS_PER_PAGE = 20;

export default async function CoachingDirectoryRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    let initialCoachings = [];
    let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };
    let initialFilters = { name: '', state: '', city: '', exam: '', course: '' };

    try {
        await dbConnect();
        const viewer = await getViewerAccess();
        const built = buildCoachingDirectoryQuery(resolvedSearchParams, viewer.isAdmin);
        initialFilters = built.filters;

        const total = await Coaching.countDocuments(built.query);
        const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
        const parsedPage = Number(initialPageParam);
        const resolvedPage =
            Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
                ? parsedPage
                : 1;
        const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

        const coachingQuery = Coaching.find(built.query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(ITEMS_PER_PAGE);

        if (!viewer.isAuthenticated) {
            coachingQuery.select(
                '_id slug name instituteName brand_name city state location address_line1 country logo_url logoUrl description_short description website_url website exam_types courses_offered phone_primary phone contact_visibility is_approved createdAt'
            );
        }

        const coachings = await coachingQuery.lean();
        initialCoachings = JSON.parse(
            JSON.stringify(coachings.map((c) => sanitizeCoachingRecord(c, viewer)))
        );
        initialPagination = {
            total,
            page: resolvedPage,
            limit: ITEMS_PER_PAGE,
            pages: totalPages,
        };
    } catch (error) {
        console.error('Failed to fetch coaching data on server:', error);
    }

    return (
        <CoachingClient
            initialCoachings={initialCoachings}
            initialPagination={initialPagination}
            initialFilters={initialFilters}
        />
    );
}
