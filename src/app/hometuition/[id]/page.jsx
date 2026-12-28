import { cache } from 'react';
import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import { getViewerAccess, isRecordOwner, sanitizeHomeTuitionRecord } from '@/lib/privacy';
import HomeTuitionDetailClient from './HomeTuitionDetailClient';

export const dynamic = 'force-dynamic';

const getRawHomeTuition = cache(async (id) => {
  if (!isValidObjectId(id)) return null;
  try {
    await dbConnect();
    return await HomeTuition.findById(id).lean();
  } catch {
    return null;
  }
});

export async function generateMetadata(props) {
  const params = await props.params;
  const raw = await getRawHomeTuition(params.id);
  if (!raw || raw.isApproved === false) {
    return {
      title: 'Home Tuition Requirement',
      description: 'Explore verified home tuition requirements on TeachingCommunity.',
    };
  }

  const location = [raw.city, raw.state].filter(Boolean).join(', ');
  return {
    title: `${raw.subject || 'Home'} Tuition${raw.classGrade ? ` (${raw.classGrade})` : ''}`,
    description: [
      `${raw.subject || 'Home'} tuition requirement`,
      raw.classGrade ? `for ${raw.classGrade}` : '',
      location ? `in ${location}` : '',
      'on TeachingCommunity.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export default async function HomeTuitionDetailPage(props) {
  const params = await props.params;
  const [rawPost, viewer] = await Promise.all([
    getRawHomeTuition(params.id),
    getViewerAccess(),
  ]);

  if (
    !rawPost ||
    (rawPost.isApproved === false &&
      !viewer.isAdmin &&
      !isRecordOwner(viewer, rawPost.userEmail))
  ) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <h2 className="text-2xl font-bold text-gray-700 mb-4">Post not found</h2>
        <Link href="/hometuition" className="text-blue-600 hover:underline">
          Back to Home Tuitions
        </Link>
      </div>
    );
  }

  const sanitizedPost = JSON.parse(
    JSON.stringify(sanitizeHomeTuitionRecord(rawPost, viewer))
  );

  return <HomeTuitionDetailClient post={sanitizedPost} postId={String(rawPost._id)} />;
}
