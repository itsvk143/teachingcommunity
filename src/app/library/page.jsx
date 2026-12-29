import dbConnect from '@/lib/dbConnect';
import LibraryResource, { LIBRARY_RESOURCE_TYPES } from '@/model/LibraryResource';
import { escapeRegex, getSessionUser } from '@/lib/security';
import { serializeLibraryResource } from '@/lib/libraryUtils';
import LibraryClient from './LibraryClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Digital Library',
  description: 'Access verified study materials, previous papers, video lectures, and academic resources.',
};

const ITEMS_PER_PAGE = 12;

export default async function LibraryPage(props) {
  const sp = props?.searchParams ? await props.searchParams : {};
  const getStr = (k) =>
    typeof sp?.[k] === 'string'
      ? sp[k].trim()
      : Array.isArray(sp?.[k]) && typeof sp[k][0] === 'string'
        ? sp[k][0].trim()
        : '';

  const search = getStr('search');
  const subject = getStr('subject');
  const exam = getStr('exam');
  const classLevel = getStr('classLevel');
  const resourceType = getStr('resourceType');
  const pageParam = getStr('page');

  const initialFilters = {
    search,
    subject,
    exam,
    classLevel,
    resourceType,
  };

  let initialResources = [];
  let initialPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };

  try {
    await dbConnect();
    const sessionUser = await getSessionUser();

    const clauses = [{ isApproved: { $ne: false } }];
    if (search) {
      const re = new RegExp(escapeRegex(search, 100), 'i');
      clauses.push({
        $or: [{ title: re }, { description: re }, { subject: re }, { exam: re }],
      });
    }
    if (subject) clauses.push({ subject: new RegExp(escapeRegex(subject, 100), 'i') });
    if (exam) clauses.push({ exam: new RegExp(escapeRegex(exam, 100), 'i') });
    if (classLevel) clauses.push({ classLevel: new RegExp(escapeRegex(classLevel, 80), 'i') });
    if (resourceType && LIBRARY_RESOURCE_TYPES.includes(resourceType)) {
      clauses.push({ resourceType });
    }

    const query = clauses.length === 1 ? clauses[0] : { $and: clauses };
    const total = await LibraryResource.countDocuments(query);
    const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
    const parsedPage = Number(pageParam);
    const resolvedPage =
      Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= totalPages
        ? parsedPage
        : 1;
    const skip = (resolvedPage - 1) * ITEMS_PER_PAGE;

    const docs = await LibraryResource.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(ITEMS_PER_PAGE)
      .lean();

    const viewerId = sessionUser?.id ? String(sessionUser.id) : undefined;
    initialResources = JSON.parse(
      JSON.stringify(docs.map((d) => serializeLibraryResource(d, viewerId)))
    );
    initialPagination = {
      total,
      page: resolvedPage,
      limit: ITEMS_PER_PAGE,
      pages: totalPages,
    };
  } catch (err) {
    console.error('Failed to fetch digital library on server:', err);
  }

  return (
    <LibraryClient
      initialResources={initialResources}
      initialPagination={initialPagination}
      initialFilters={initialFilters}
    />
  );
}
