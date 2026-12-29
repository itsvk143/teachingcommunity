import React from 'react';
import Link from 'next/link';
import TeacherProfileView from '@/components/TeacherProfileView';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getViewerAccess, sanitizeTeacherDetail } from '@/lib/privacy';
import { getSiteUrl } from '@/lib/siteUrl';
import { buildPersonJsonLd } from '@/lib/jsonLd';
import JsonLd from '@/components/JsonLd';

export const dynamic = 'force-dynamic';

async function getTeacher(id) {
  await dbConnect();
  try {
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      const teacher = await Teacher.findById(id).lean();
      if (teacher) return teacher;
    }

    // Indexed lookup by unique_id or slug without full-collection scan
    const bySlugOrUnique = await Teacher.findOne({
      $or: [{ slug: id }, { unique_id: id }],
    }).lean();

    return bySlugOrUnique || null;
  } catch (error) {
    console.error("Error fetching teacher:", error);
    return null;
  }
}

export async function generateMetadata(props) {
  const params = await props.params;
  const teacher = await getTeacher(params.id);
  if (!teacher) {
    return {
      title: 'Educator Profile Not Found',
      description: 'Requested educator profile could not be found on TeachingCommunity.',
    };
  }
  const subjects = Array.isArray(teacher.subject)
    ? teacher.subject.filter(Boolean).slice(0, 3).join(', ')
    : teacher.subject || '';
  const location = [teacher.city, teacher.state].filter(Boolean).join(', ');
  const roleLabel = teacher.designation || 'Educator';
  return {
    title: `${teacher.name} — ${roleLabel}`,
    description: [
      `${teacher.name}, ${roleLabel}`,
      subjects ? `teaching ${subjects}` : '',
      location ? `in ${location}` : '',
      'on TeachingCommunity.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export default async function TeacherProfilePage(props) {
  const params = await props.params;
  const [rawTeacher, session] = await Promise.all([
    getTeacher(params.id),
    getServerSession(authOptions),
  ]);
  const viewer = await getViewerAccess(session?.user ?? null);

  if (!rawTeacher) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <h1 className="text-6xl font-bold text-gray-200">404</h1>
        <p className="text-gray-500 mt-2">Teacher profile not found</p>
        <Link href="/teacherspublic" className="mt-6 text-blue-600 hover:underline">
          Back to Directory
        </Link>
      </div>
    );
  }

  const teacher = sanitizeTeacherDetail(rawTeacher, viewer);
  const userRole = session?.user?.role;
  const userEmail = (session?.user?.email || '').trim().toLowerCase();
  const isOwner = Boolean(userEmail && rawTeacher.email && userEmail === String(rawTeacher.email).trim().toLowerCase());
  const canViewSalary = Boolean(teacher.canViewSalary);

  let canMessage = false;
  if (userEmail && !isOwner && !viewer.isSuspended) {
    if (['coaching', 'school', 'consultant', 'admin', 'hr', 'parent', 'student'].includes(userRole)) {
      canMessage = true;
    } else {
      const [hasCoaching, hasSchool, hasConsultant, hasParent, hasStudent] = await Promise.all([
        Coaching.exists({ email: userEmail }),
        School.exists({ email: userEmail }),
        Consultant.exists({ email: userEmail }),
        ParentProfile.exists({ userEmail }),
        StudentProfile.exists({ userEmail })
      ]);
      canMessage = !!(hasCoaching || hasSchool || hasConsultant || hasParent || hasStudent);
    }
  }

  const siteUrl = getSiteUrl();
  const personJsonLd = buildPersonJsonLd(teacher, {
    url: `${siteUrl}/teacherspublic/${teacher._id}`,
  });

  return (
    <>
      <JsonLd data={personJsonLd} />
      <div className="min-h-screen bg-gray-50 flex items-center justify-center py-8">
        <div className="w-full max-w-7xl mx-auto px-4">
          <TeacherProfileView teacher={teacher} canViewSalary={canViewSalary} canMessage={canMessage} />
        </div>
      </div>
    </>
  );
}