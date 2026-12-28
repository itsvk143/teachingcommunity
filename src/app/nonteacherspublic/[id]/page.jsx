import { cache } from 'react';
import Link from 'next/link';
import { isValidObjectId } from 'mongoose';
import { ArrowLeft, UserCog } from 'lucide-react';
import dbConnect from '@/lib/dbConnect';
import NonTeacher from '@/model/NonTeacher';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import { getViewerAccess, sanitizeNonTeacherDetail } from '@/lib/privacy';
import { getSiteUrl } from '@/lib/siteUrl';
import { buildPersonJsonLd } from '@/lib/jsonLd';
import JsonLd from '@/components/JsonLd';
import NonTeacherDetailClient from './NonTeacherDetailClient';

export const dynamic = 'force-dynamic';

const getRawNonTeacher = cache(async (id) => {
  try {
    await dbConnect();
    if (isValidObjectId(id)) {
      const staff = await NonTeacher.findById(id).lean();
      if (staff) return staff;
    }
    return await NonTeacher.findOne({
      $or: [{ slug: id }, { unique_id: id }],
    }).lean();
  } catch {
    return null;
  }
});

export async function generateMetadata(props) {
  const params = await props.params;
  const staff = await getRawNonTeacher(params.id);
  if (!staff) {
    return {
      title: 'Staff Profile Not Found',
      description: 'Requested non-teaching staff profile could not be found on TeachingCommunity.',
    };
  }

  const roles = Array.isArray(staff.jobRole)
    ? staff.jobRole.filter(Boolean).slice(0, 3).join(', ')
    : staff.jobRole || 'Education Support Staff';
  const location = [staff.city, staff.state].filter(Boolean).join(', ');

  return {
    title: `${staff.name} — ${roles}`,
    description: [
      `${staff.name}, ${roles}`,
      location ? `in ${location}` : '',
      'on TeachingCommunity.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export default async function NonTeacherPublicDetailPage(props) {
  const params = await props.params;
  const [rawStaff, viewer] = await Promise.all([
    getRawNonTeacher(params.id),
    getViewerAccess(),
  ]);

  if (!rawStaff) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center">
          <div className="bg-red-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <UserCog className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Profile Not Found</h2>
          <p className="text-gray-500 mb-6">The requested staff profile could not be found.</p>
          <Link
            href="/nonteacherspublic"
            className="inline-flex items-center justify-center px-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition w-full"
          >
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Directory
          </Link>
        </div>
      </div>
    );
  }

  const profile = JSON.parse(
    JSON.stringify(sanitizeNonTeacherDetail(rawStaff, viewer))
  );

  const userRole = viewer.user?.role;
  const userEmail = viewer.emailNormalized;
  const isOwner = Boolean(
    userEmail && rawStaff.email && userEmail === String(rawStaff.email).trim().toLowerCase()
  );
  const canViewDetail = Boolean(viewer.isPrivilegedRecruiter || isOwner);

  let canMessage = false;
  if (userEmail && !isOwner && !viewer.isSuspended) {
    if (
      userRole &&
      ['coaching', 'school', 'consultant', 'admin', 'hr', 'parent', 'student'].includes(userRole)
    ) {
      canMessage = true;
    } else {
      const [hasCoaching, hasSchool, hasConsultant, hasParent, hasStudent] = await Promise.all([
        Coaching.exists({ email: userEmail }),
        School.exists({ email: userEmail }),
        Consultant.exists({ email: userEmail }),
        ParentProfile.exists({ userEmail }),
        StudentProfile.exists({ userEmail }),
      ]);
      canMessage = Boolean(
        hasCoaching || hasSchool || hasConsultant || hasParent || hasStudent
      );
    }
  }

  const siteUrl = getSiteUrl();
  const jsonLd = buildPersonJsonLd(profile, {
    url: `${siteUrl}/nonteacherspublic/${profile._id}`,
  });

  return (
    <>
      <JsonLd data={jsonLd} />
      <NonTeacherDetailClient
        profile={profile}
        isAdmin={canViewDetail}
        canMessage={canMessage}
      />
    </>
  );
}
