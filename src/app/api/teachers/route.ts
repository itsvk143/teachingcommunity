import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import {
  escapeRegex,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
  validateExternalUrlFields,
} from '@/lib/security';
import {
  getViewerAccess,
  sanitizeTeacherDetail,
  sanitizeTeacherListItem,
} from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';
import { buildTeacherDirectoryQuery } from '@/lib/directoryQueries';
import { normalizeLanguagesInput } from '@/utils/locations';
import { validateTeacherSupplementalFields, validateWorkHistory } from '@/lib/teacherProfileUtils';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const TEACHER_CREATE_ALLOWED_FIELDS = [
  'name',
  'email',
  'phone',
  'whatsapp',
  'contactVisibility',
  'categories',
  'category',
  'designation',
  'gender',
  'maritalStatus',
  'subject',
  'education',
  'experience',
  'country',
  'state',
  'nativeState',
  'preferedState',
  'currentlyWorkingIn',
  'city',
  'languages',
  'exams',
  'age',
  'dob',
  'dobVisibility',
  'photoUrl',
  'about',
  'qualifications',
  'maxQualification',
  'graduationQualification',
  'maxQualificationCollege',
  'graduationCollege',
  'educationalQualification',
  'currentInstitute',
  'currentEmployeeCode',
  'previousInstitutes',
  'previousEmployeeCodes',
  'workHistory',
  'boards',
  'classLevels',
  'skills',
  'certifications',
  'achievements',
  'ctc',
  'isImmediateAvailable',
  'noticePeriod',
  'resumeLink',
  'teachingVideoLink',
  'socialLinks',
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    let filter: Record<string, unknown> = {};
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      filter = { email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') } };
    } else {
      filter = buildTeacherDirectoryQuery(searchParams, {
        allowSalaryFilter: Boolean(viewer.isAdmin || viewer.isAuthorizedRecruiter),
      }).query;
    }

    const { page, limit, skip } = parsePagination(searchParams, 20, 100);
    const teacherQuery = Teacher.find(filter)
      .sort({ sequence: 1, createdAt: 1 })
      .skip(skip)
      .limit(limit);

    if (!viewer.isAuthenticated) {
      teacherQuery.select(
        '_id unique_id slug name designation subject categories category experience country city state preferedState boards exams photoUrl currentInstitute currentlyWorkingIn languages isVerified isImmediateAvailable noticePeriod resumeLink sequence contactVisibility'
      );
    }

    const [teachers, total] = await Promise.all([
      teacherQuery.lean(),
      Teacher.countDocuments(filter),
    ]);

    const safeTeachers = email
      ? teachers.map((t) => sanitizeTeacherDetail(t, viewer))
      : teachers.map((t) => sanitizeTeacherListItem(t, viewer));

    return NextResponse.json({
      teachers: safeTeachers,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('GET /api/teachers error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch teachers' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(
      `teacher-create:${user.id}:${clientIp}`,
      10,
      60 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many profile creation requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json();
    await dbConnect();

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      TEACHER_CREATE_ALLOWED_FIELDS
    );

    if (safeData.ctc !== undefined) {
      // preserve existing string coercion cleanly
    }
    if (safeData.isImmediateAvailable !== undefined) {
      safeData.isImmediateAvailable = Boolean(safeData.isImmediateAvailable);
    }
    if (typeof safeData.noticePeriod === 'string') {
      safeData.noticePeriod = safeData.noticePeriod.trim().slice(0, 80);
    }

    const imageValidation = validateAndNormalizeImageFields(safeData, ['photoUrl']);
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(
      safeData,
      ['resumeLink', 'teachingVideoLink'],
      ['socialLinks']
    );
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    const country = typeof safeData.country === 'string' ? safeData.country.trim().slice(0, 100) : '';
    const state = typeof safeData.state === 'string' ? safeData.state.trim().slice(0, 100) : '';
    const city = typeof safeData.city === 'string' ? safeData.city.trim().slice(0, 100) : '';
    if (!country || !state || !city) {
      return NextResponse.json(
        { error: 'Country, State, and City are required' },
        { status: 400 }
      );
    }
    safeData.country = country;
    safeData.state = state;
    safeData.city = city;

    const normalizedLanguages = normalizeLanguagesInput(safeData.languages);
    if (normalizedLanguages.length === 0) {
      return NextResponse.json(
        { error: 'At least one language known is required' },
        { status: 400 }
      );
    }
    safeData.languages = normalizedLanguages;

    if (safeData.workHistory !== undefined) {
      const workValidation = validateWorkHistory(safeData.workHistory);
      if (!workValidation.ok) {
        return NextResponse.json({ error: workValidation.error }, { status: 400 });
      }
      safeData.workHistory = workValidation.entries;
    }

    const supplementalValidation = validateTeacherSupplementalFields(safeData);
    if (!supplementalValidation.ok) {
      return NextResponse.json({ error: supplementalValidation.error }, { status: 400 });
    }

    const rawEmail =
      user.role === 'admin' && typeof safeData.email === 'string' && safeData.email.trim()
        ? safeData.email
        : user.email || (typeof safeData.email === 'string' ? safeData.email : '');

    if (!rawEmail || typeof rawEmail !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const email = rawEmail.trim().toLowerCase();
    const existing = await Teacher.findOne({
      email: { $regex: new RegExp(`^${escapeRegex(email, 254)}$`, 'i') },
    });
    if (existing) {
      return NextResponse.json({ error: 'Teacher already exists' }, { status: 409 });
    }

    const phoneStr = typeof safeData.phone === 'string' ? safeData.phone : '';
    const slug = `${slugify(`${email}-${phoneStr}`)}-${Date.now()}`;

    const lastTeacher = (await Teacher.findOne()
      .sort({ sequence: -1 })
      .select('sequence')
      .lean()) as { sequence?: number } | null;

    const nextSequence =
      lastTeacher && typeof lastTeacher.sequence === 'number'
        ? lastTeacher.sequence + 1
        : 1;

    const newTeacher = await Teacher.create({
      ...safeData,
      email,
      slug,
      sequence: nextSequence,
      isVerified: false,
    });

    await upgradeUserRoleSafely(user.id, 'teacher');

    return NextResponse.json(newTeacher, { status: 201 });
  } catch (err) {
    console.error('POST /api/teachers error:', err);
    return NextResponse.json(
      { error: 'Failed to create teacher' },
      { status: 500 }
    );
  }
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9@.-]/g, '');
}
