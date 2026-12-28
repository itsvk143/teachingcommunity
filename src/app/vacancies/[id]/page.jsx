import Link from 'next/link';
import { cache } from 'react';
import { isValidObjectId } from 'mongoose';
import { X } from 'lucide-react';
import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import User from '@/model/User';
import { getViewerAccess } from '@/lib/privacy';
import { getSiteUrl } from '@/lib/siteUrl';
import { buildJobPostingJsonLd } from '@/lib/jsonLd';
import JsonLd from '@/components/JsonLd';
import VacancyDetailClient from './VacancyDetailClient';

export const dynamic = 'force-dynamic';

const REGISTERED_MEMBER_ROLES = new Set([
  'teacher',
  'non-teacher',
  'coaching',
  'school',
  'consultant',
  'admin',
  'hr',
]);

const getVacancyRecord = cache(async (id) => {
  if (!isValidObjectId(id)) return null;
  try {
    await dbConnect();
    const doc = await Vacancy.findById(id)
      .populate({
        path: 'postedBy',
        model: User,
        select: 'name',
      })
      .lean();
    return doc ? JSON.parse(JSON.stringify(doc)) : null;
  } catch {
    return null;
  }
});

export async function generateMetadata(props) {
  const params = await props.params;
  const vacancy = await getVacancyRecord(params.id);
  if (!vacancy || vacancy.isApproved === false) {
    return {
      title: 'Education Job Opportunity',
      description: 'View teaching and academic career opportunities on TeachingCommunity.',
    };
  }
  return {
    title: `${vacancy.jobTitle} at ${vacancy.companyName}`,
    description: `${vacancy.jobTitle} opening at ${vacancy.companyName}${vacancy.location ? ` (${vacancy.location})` : ''} on TeachingCommunity.`,
  };
}

export default async function VacancyDetailPage(props) {
  const params = await props.params;
  const [viewer, vacancy] = await Promise.all([
    getViewerAccess(),
    getVacancyRecord(params.id),
  ]);

  const role = viewer.user?.role;
  const isRegisteredUser = Boolean(
    viewer.isAuthenticated && !viewer.isSuspended && role && REGISTERED_MEMBER_ROLES.has(role)
  );

  if (!isRegisteredUser) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <X className="w-8 h-8 text-red-500" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-6">
            You must be a registered member (Teacher, Staff, Institute, or Consultant) to view detailed job descriptions and apply.
          </p>
          <Link
            href="/login"
            className="px-6 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition w-full block"
          >
            Log In to Access
          </Link>
        </div>
      </div>
    );
  }

  const posterId =
    vacancy?.postedBy && typeof vacancy.postedBy === 'object' && '_id' in vacancy.postedBy
      ? String(vacancy.postedBy._id)
      : vacancy?.postedBy
        ? String(vacancy.postedBy)
        : '';

  const canView =
    vacancy &&
    (vacancy.isApproved !== false ||
      viewer.isAdmin ||
      (Boolean(viewer.user?.id) && posterId === String(viewer.user?.id)));

  if (!canView) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 text-center max-w-md w-full">
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Vacancy Not Found</h1>
          <p className="text-gray-600 mb-6">The job opportunity you are looking for is unavailable or has been removed.</p>
          <Link
            href="/vacancies"
            className="inline-block px-6 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition-colors"
          >
            Back to Vacancies
          </Link>
        </div>
      </div>
    );
  }

  const siteUrl = getSiteUrl();
  const jobJsonLd = buildJobPostingJsonLd(vacancy, siteUrl);

  return (
    <>
      <JsonLd data={jobJsonLd} />
      <VacancyDetailClient vacancy={vacancy} vacancyId={String(vacancy._id)} />
    </>
  );
}
