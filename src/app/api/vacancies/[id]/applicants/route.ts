import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Application from '@/model/Application';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import Vacancy from '@/model/Vacancy';
import { requireAuth } from '@/lib/security';

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id: vacancyId } = params;
    if (!mongoose.isValidObjectId(vacancyId)) {
      return NextResponse.json({ message: 'Invalid vacancy ID' }, { status: 400 });
    }

    await dbConnect();

    const vacancy = (await Vacancy.findById(vacancyId).lean()) as {
      _id: unknown;
      postedBy?: string;
      contactEmail?: string;
      vacancyCategory?: string;
    } | null;

    if (!vacancy) {
      return NextResponse.json({ message: 'Vacancy not found' }, { status: 404 });
    }

    const userEmail = (user.email || '').trim().toLowerCase();
    const isAdminOrHr = user.role === 'admin' || user.role === 'hr';
    const isDirectOwner = Boolean(user.id && vacancy.postedBy && String(vacancy.postedBy) === String(user.id));

    // Verify organization recruiter ownership (never trusting client headers or arbitrary companyName string)
    let isAuthorizedOrgOwner = false;
    if (!isAdminOrHr && !isDirectOwner && vacancy.postedBy) {
      const ownerQuery = {
        $and: [
          {
            $or: [
              { owner_user_id: user.id },
              ...(userEmail ? [{ email: userEmail }] : []),
            ],
          },
          { is_approved: { $ne: false } },
          {
            $or: [
              { owner_user_id: vacancy.postedBy },
              ...(vacancy.contactEmail ? [{ email: String(vacancy.contactEmail).trim().toLowerCase() }] : []),
            ],
          },
        ],
      };

      const [ownsCoaching, ownsSchool, ownsConsultant] = await Promise.all([
        Coaching.exists(ownerQuery),
        School.exists(ownerQuery),
        Consultant.exists(ownerQuery),
      ]);
      isAuthorizedOrgOwner = Boolean(ownsCoaching || ownsSchool || ownsConsultant);
    }

    if (!isAdminOrHr && !isDirectOwner && !isAuthorizedOrgOwner) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const applications = (await Application.find({ vacancyId })
      .populate('userId', 'name email role')
      .sort({ createdAt: -1 })
      .lean()) as unknown as Array<{
      _id: unknown;
      vacancyId: unknown;
      appliedAt?: Date;
      createdAt?: Date;
      userId?: { _id?: unknown; name?: string; email?: string; role?: string } | null;
    }>;

    const emailCandidates = new Set<string>();
    const uniqueNormalizedEmails: string[] = [];

    for (const app of applications) {
      const rawEmail = app.userId?.email?.trim();
      if (!rawEmail) continue;
      const normalized = rawEmail.toLowerCase();
      if (!emailCandidates.has(normalized)) {
        uniqueNormalizedEmails.push(normalized);
      }
      emailCandidates.add(normalized);
      emailCandidates.add(rawEmail);
    }

    const queryEmails = Array.from(emailCandidates);
    const [teacherProfiles, nonTeacherProfiles] =
      uniqueNormalizedEmails.length > 0
        ? await Promise.all([
            Teacher.find({ email: { $in: queryEmails } })
              .select(
                'name email phone whatsapp currentlyWorkingIn currentInstitute maxQualification experience city state subject resumeLink unique_id'
              )
              .lean(),
            NonTeacher.find({ email: { $in: queryEmails } })
              .select(
                'name email phone whatsapp currentInstitute maxQualification experience city state jobRole resumeLink unique_id'
              )
              .lean(),
          ])
        : [[], []];

    const teacherByEmail = new Map<string, Record<string, unknown>>();
    for (const profile of teacherProfiles as Array<Record<string, unknown>>) {
      if (typeof profile.email === 'string') {
        teacherByEmail.set(profile.email.trim().toLowerCase(), profile);
      }
    }

    const nonTeacherByEmail = new Map<string, Record<string, unknown>>();
    for (const profile of nonTeacherProfiles as Array<Record<string, unknown>>) {
      if (typeof profile.email === 'string') {
        nonTeacherByEmail.set(profile.email.trim().toLowerCase(), profile);
      }
    }

    const enhancedApplications = applications.map((app) => {
      const applicantEmail = app.userId?.email?.trim().toLowerCase();
      if (!app.userId || !applicantEmail) {
        return {
          ...app,
          applicantType: 'Profile Unavailable',
          profile: null,
        };
      }

      const preferNonTeaching =
        vacancy.vacancyCategory === 'Non-Teaching' || app.userId.role === 'non-teacher';

      const teacherProfile = teacherByEmail.get(applicantEmail) || null;
      const nonTeacherProfile = nonTeacherByEmail.get(applicantEmail) || null;

      const chosenProfile = preferNonTeaching
        ? nonTeacherProfile || teacherProfile
        : teacherProfile || nonTeacherProfile;

      const applicantType = nonTeacherProfile && (preferNonTeaching || !teacherProfile)
        ? 'Non-Teaching'
        : teacherProfile
          ? 'Teaching'
          : 'Profile Incomplete';

      return {
        ...app,
        applicantType,
        profile: chosenProfile || null,
      };
    });

    return NextResponse.json(enhancedApplications, { status: 200 });
  } catch (error) {
    console.error('Error fetching applicants:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
