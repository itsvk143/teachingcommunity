import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import User from '@/model/User';
import VacanciesClient from './VacanciesClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { buildVacancyDirectoryQuery } from '@/lib/directoryQueries';

export const dynamic = 'force-dynamic';

// Server rendering for better SEO & performance
export const metadata = {
    title: 'Job Vacancies',
    description: 'Browse the latest teaching and non-teaching job vacancies across India.',
};

const ITEMS_PER_PAGE = 9;

export default async function VacanciesPageRoot(props) {
    const resolvedSearchParams = props?.searchParams ? await props.searchParams : {};
    const initialPageParam =
        typeof resolvedSearchParams?.page === 'string'
            ? resolvedSearchParams.page
            : Array.isArray(resolvedSearchParams?.page)
                ? resolvedSearchParams.page[0] || ''
                : '';

    const session = await getServerSession(authOptions);

    const isRegisteredUser =
        session?.user &&
        ['teacher', 'non-teacher', 'school', 'coaching', 'consultant', 'admin', 'hr'].includes(session.user?.role);

    if (!session || !isRegisteredUser) {
        // Avoid fetching DB and rendering the full client page if unauthorized
        return <VacanciesClient initialVacancies={[]} unauthorized={true} />;
    }

    const built = buildVacancyDirectoryQuery(resolvedSearchParams, false);
    let initialVacancies = [];
    let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };

    try {
        await dbConnect();
        const total = await Vacancy.countDocuments(built.query);
        const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
        const parsedPage = Number(initialPageParam);
        const resolvedPage =
            Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
                ? parsedPage
                : 1;
        const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

        const vacancies = await Vacancy.find(built.query)
            .populate({ path: 'postedBy', model: User, select: 'name' })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(ITEMS_PER_PAGE)
            .lean();

        // Serialize MongoDB objects (ObjectId, Date) to pass safely to Client Components
        initialVacancies = JSON.parse(JSON.stringify(vacancies));
        initialPagination = {
            total,
            page: resolvedPage,
            limit: ITEMS_PER_PAGE,
            pages: totalPages,
        };
    } catch (error) {
        console.error('Failed to fetch vacancies on server:', error);
    }

    return (
        <VacanciesClient
            initialVacancies={initialVacancies}
            initialPagination={initialPagination}
            initialFilters={built.filters}
        />
    );
}
