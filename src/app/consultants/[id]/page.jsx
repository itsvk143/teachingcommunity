import { cache } from 'react';
import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import { getViewerAccess, isRecordOwner, sanitizeConsultantRecord } from '@/lib/privacy';
import ConsultantDetailClient from './ConsultantDetailClient';

export const dynamic = 'force-dynamic';

const getRawConsultant = cache(async (id) => {
  try {
    await dbConnect();
    if (isValidObjectId(id)) {
      const doc = await Consultant.findById(id).lean();
      if (doc) return doc;
    }
    return await Consultant.findOne({
      $or: [{ slug: id }, { unique_id: id }],
    }).lean();
  } catch {
    return null;
  }
});

export async function generateMetadata(props) {
  const params = await props.params;
  const raw = await getRawConsultant(params.id);
  if (!raw || raw.is_approved === false) {
    return {
      title: 'Consultant Profile Not Found',
      description: 'Requested education recruitment consultant profile could not be found.',
    };
  }

  const firmName = raw.brand_name || raw.name || 'Education Consultant';
  const location = [raw.city, raw.state].filter(Boolean).join(', ');
  return {
    title: `${firmName} — Recruitment Consultant`,
    description: [
      `${firmName} education recruitment services`,
      location ? `in ${location}` : '',
      'on TeachingCommunity.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export default async function ConsultantDetailPage(props) {
  const params = await props.params;
  const [rawConsultant, viewer] = await Promise.all([
    getRawConsultant(params.id),
    getViewerAccess(),
  ]);

  if (
    !rawConsultant ||
    (rawConsultant.is_approved === false &&
      !viewer.isAdmin &&
      !isRecordOwner(viewer, rawConsultant.email, rawConsultant.owner_user_id))
  ) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Profile Not Found</h2>
        <p className="text-gray-600 mb-6 text-center">
          The consultant profile you are looking for does not exist or has been removed.
        </p>
        <Link
          href="/consultants"
          className="px-6 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition"
        >
          Return to Directory
        </Link>
      </div>
    );
  }

  const sanitizedConsultant = JSON.parse(
    JSON.stringify(sanitizeConsultantRecord(rawConsultant, viewer))
  );
  const canEdit = Boolean(
    viewer.isAdmin ||
      isRecordOwner(viewer, rawConsultant.email, rawConsultant.owner_user_id)
  );

  return <ConsultantDetailClient consultant={sanitizedConsultant} canEdit={canEdit} />;
}
