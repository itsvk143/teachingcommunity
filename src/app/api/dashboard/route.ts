import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import Consultant from '@/model/Consultant';
import HomeTuition from '@/model/HomeTuition';
import Vacancy from '@/model/Vacancy';
import Application from '@/model/Application';
import SavedItem from '@/model/SavedItem';
import LibraryResource from '@/model/LibraryResource';
import {
  escapeRegex,
  requireAuth,
  type SessionUser,
} from '@/lib/security';
import {
  sanitizeCoachingRecord,
  sanitizeConsultantRecord,
  sanitizeHomeTuitionRecord,
  sanitizeNonTeacherDetail,
  sanitizeNonTeacherListItem,
  sanitizeSchoolRecord,
  sanitizeTeacherDetail,
  sanitizeTeacherListItem,
  type ViewerAccess,
} from '@/lib/privacy';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function buildOwnerViewer(user: SessionUser, normalizedEmail: string): ViewerAccess {
  return {
    user,
    isAuthenticated: true,
    isSuspended: false,
    isAdmin: user.role === 'admin',
    isAuthorizedRecruiter: true,
    isAuthorizedEducator: true,
    emailNormalized: normalizedEmail,
  };
}

async function fetchProfilesSection(user: SessionUser, normalizedEmail: string) {
  const userId = user.id && isValidObjectId(user.id) ? String(user.id) : '';
  const hasOwnerId = Boolean(userId);
  const orgQuery = hasOwnerId
    ? { $or: [{ owner_user_id: userId }, { email: normalizedEmail }] }
    : { email: normalizedEmail };

  const [
    exactTeacher,
    exactNonTeacher,
    exactCoaching,
    exactSchool,
    parentProfile,
    studentProfile,
    exactConsultant,
  ] = await Promise.all([
    Teacher.findOne({ email: normalizedEmail }).lean(),
    NonTeacher.findOne({ email: normalizedEmail }).lean(),
    Coaching.findOne(orgQuery).lean(),
    School.findOne(orgQuery).lean(),
    ParentProfile.findOne({ userEmail: normalizedEmail }).lean(),
    StudentProfile.findOne({ userEmail: normalizedEmail }).lean(),
    Consultant.findOne(
      hasOwnerId ? { $or: [{ owner_user_id: userId }, { email: normalizedEmail }] } : { email: normalizedEmail }
    ).lean(),
  ]);

  let teacherDoc = exactTeacher;
  let nonTeacherDoc = exactNonTeacher;
  let coachingDoc = exactCoaching;
  let schoolDoc = exactSchool;
  let consultantDoc = exactConsultant;

  // Legacy case-insensitive fallback ONLY when exact normalized matches found nothing
  const foundAnyExact = Boolean(
    teacherDoc || nonTeacherDoc || coachingDoc || schoolDoc || parentProfile || studentProfile || consultantDoc
  );

  if (!foundAnyExact && normalizedEmail) {
    const emailRegex = new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i');
    const [legTeacher, legNonTeacher, legCoaching, legSchool, legConsultant] = await Promise.all([
      Teacher.findOne({ email: { $regex: emailRegex } }).lean(),
      NonTeacher.findOne({ email: { $regex: emailRegex } }).lean(),
      Coaching.findOne({ email: { $regex: emailRegex } }).lean(),
      School.findOne({ email: { $regex: emailRegex } }).lean(),
      Consultant.findOne({ email: { $regex: emailRegex } }).lean(),
    ]);
    teacherDoc = legTeacher;
    nonTeacherDoc = legNonTeacher;
    coachingDoc = legCoaching;
    schoolDoc = legSchool;
    consultantDoc = legConsultant;
  }

  const viewer = buildOwnerViewer(user, normalizedEmail);

  let roleSync: { needsSync: boolean; role?: string } = { needsSync: false };
  if (user.role === 'user' && userId) {
    let targetRole: string | null = null;
    if (consultantDoc) targetRole = 'consultant';
    else if (coachingDoc) targetRole = 'coaching';
    else if (schoolDoc) targetRole = 'school';
    else if (teacherDoc) targetRole = 'teacher';
    else if (nonTeacherDoc) targetRole = 'non-teacher';
    else if (parentProfile) targetRole = 'parent';
    else if (studentProfile) targetRole = 'student';

    if (targetRole) {
      roleSync = { needsSync: true, role: targetRole };
    }
  }

  return {
    teacherProfile: teacherDoc ? sanitizeTeacherDetail(teacherDoc, viewer) : null,
    nonTeacherProfile: nonTeacherDoc ? sanitizeNonTeacherDetail(nonTeacherDoc, viewer) : null,
    coachingProfile: coachingDoc ? sanitizeCoachingRecord(coachingDoc, viewer) : null,
    schoolProfile: schoolDoc ? sanitizeSchoolRecord(schoolDoc, viewer) : null,
    parentProfile: parentProfile || null,
    studentProfile: studentProfile || null,
    consultantProfile: consultantDoc ? sanitizeConsultantRecord(consultantDoc, viewer) : null,
    roleSync,
  };
}

async function fetchActivitySection(user: SessionUser, normalizedEmail: string) {
  const userId = user.id ? String(user.id) : '';
  const validObjectId = isValidObjectId(userId);
  const viewer = buildOwnerViewer(user, normalizedEmail);

  const [homeTuitionsRaw, vacanciesRaw, applicationsRaw, savedRaw] = await Promise.all([
    HomeTuition.find({ userEmail: normalizedEmail })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    userId
      ? Vacancy.find({ postedBy: userId })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : Promise.resolve([]),
    validObjectId
      ? Application.find({ userId })
          .populate('vacancyId', 'jobTitle companyName location jobType subject isApproved')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : Promise.resolve([]),
    validObjectId
      ? SavedItem.find({ userId })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : Promise.resolve([]),
  ]);

  const savedTyped = savedRaw as Array<{
    _id: unknown;
    itemType: string;
    itemId: unknown;
    candidateKind?: string;
    folderName?: string;
    notes?: string;
    createdAt?: Date;
  }>;

  const savedVacancyIds = savedTyped.filter((s) => s.itemType === 'vacancy').map((s) => s.itemId);
  const savedCandidateIds = savedTyped.filter((s) => s.itemType === 'candidate').map((s) => s.itemId);
  const savedResourceIds = savedTyped.filter((s) => s.itemType === 'resource').map((s) => s.itemId);

  const [savedVacancies, savedTeachers, savedNonTeachers, savedResources] = await Promise.all([
    savedVacancyIds.length > 0
      ? Vacancy.find({ _id: { $in: savedVacancyIds }, isApproved: { $ne: false } })
          .select('jobTitle companyName location city state jobType salaryMin salaryMax vacancyCategory')
          .lean()
      : Promise.resolve([]),
    savedCandidateIds.length > 0
      ? Teacher.find({ _id: { $in: savedCandidateIds } }).lean()
      : Promise.resolve([]),
    savedCandidateIds.length > 0
      ? NonTeacher.find({ _id: { $in: savedCandidateIds } }).lean()
      : Promise.resolve([]),
    savedResourceIds.length > 0
      ? LibraryResource.find({ _id: { $in: savedResourceIds }, isApproved: { $ne: false } })
          .select('title subject exam classLevel resourceType url')
          .lean()
      : Promise.resolve([]),
  ]);

  const savedVacancyMap = new Map(
    (savedVacancies as Array<Record<string, unknown>>).map((v) => [String(v._id), v])
  );
  const savedTeacherMap = new Map(
    (savedTeachers as Array<Record<string, unknown>>).map((t) => [
      String(t._id),
      sanitizeTeacherListItem(t, viewer),
    ])
  );
  const savedNonTeacherMap = new Map(
    (savedNonTeachers as Array<Record<string, unknown>>).map((nt) => [
      String(nt._id),
      sanitizeNonTeacherListItem(nt, viewer),
    ])
  );
  const savedResourceMap = new Map(
    (savedResources as Array<Record<string, unknown>>).map((r) => [String(r._id), r])
  );

  const savedItems = savedTyped.map((s) => {
    const idStr = String(s.itemId);
    let item: Record<string, unknown> | null = null;
    if (s.itemType === 'vacancy') {
      item = savedVacancyMap.get(idStr) || null;
    } else if (s.itemType === 'candidate') {
      item = savedTeacherMap.get(idStr) || savedNonTeacherMap.get(idStr) || null;
    } else if (s.itemType === 'resource') {
      item = savedResourceMap.get(idStr) || null;
    }
    return {
      _id: String(s._id),
      itemType: s.itemType,
      itemId: idStr,
      candidateKind: s.candidateKind || '',
      folderName: s.folderName || 'General',
      notes: s.notes || '',
      createdAt: s.createdAt,
      item,
    };
  });

  return {
    homeTuitions: homeTuitionsRaw.map((ht) => sanitizeHomeTuitionRecord(ht, viewer)),
    userVacancies: vacanciesRaw.map((v) => ({
      ...v,
      postedBy: { _id: userId, name: user.name || '' },
    })),
    userApplications: applicationsRaw,
    savedItems,
  };
}

export async function GET(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const normalizedEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!normalizedEmail) {
      return NextResponse.json(
        { error: 'Your session is missing an email address. Please sign in again.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const section = searchParams.get('section');

    if (section === 'profiles') {
      const profilesData = await fetchProfilesSection(user, normalizedEmail);
      return NextResponse.json(profilesData);
    }

    if (section === 'activity') {
      const activityData = await fetchActivitySection(user, normalizedEmail);
      return NextResponse.json(activityData);
    }

    const [profilesData, activityData] = await Promise.all([
      fetchProfilesSection(user, normalizedEmail),
      fetchActivitySection(user, normalizedEmail),
    ]);

    return NextResponse.json({
      ...profilesData,
      ...activityData,
    });
  } catch (err) {
    console.error('GET /api/dashboard error:', (err as Error).message);
    return NextResponse.json(
      { error: 'Failed to load dashboard data.' },
      { status: 500 }
    );
  }
}
