import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import NonTeacher from '@/model/NonTeacher';
import slugify from 'slugify';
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
  sanitizeNonTeacherDetail,
  sanitizeNonTeacherListItem,
} from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';
import { buildNonTeacherDirectoryQuery } from '@/lib/directoryQueries';

const NON_TEACHER_CREATE_ALLOWED_FIELDS = [
  'name',
  'email',
  'phone',
  'whatsapp',
  'contactVisibility',
  'gender',
  'jobRole',
  'education',
  'experience',
  'country',
  'state',
  'nativeState',
  'preferedState',
  'age',
  'photoUrl',
  'maxQualification',
  'graduationQualification',
  'maxQualificationCollege',
  'graduationCollege',
  'currentInstitute',
  'currentEmployeeCode',
  'previousInstitutes',
  'previousEmployeeCodes',
  'ctc',
  'resumeLink',
  'introVideoLink',
  'socialLinks',
  'dob',
  'dobVisibility',
  'address',
  'city',
  'maritalStatus',
  'nationality',
  'religion',
  'languages',
  'careerObjective',
  'educationalQualification',
  'technicalSkills',
  'workExperience',
  'keySkills',
  'certifications',
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    let query: Record<string, unknown> = {};
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query = { email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') } };
    } else {
      query = buildNonTeacherDirectoryQuery(searchParams).query;
    }

    const { page, limit, skip } = parsePagination(searchParams, 20, 100);
    const staffQuery = NonTeacher.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    if (!viewer.isAuthenticated) {
      staffQuery.select(
        '_id unique_id slug name jobRole categories category experience city state country photoUrl currentInstitute contactVisibility'
      );
    }

    const [staff, total] = await Promise.all([
      staffQuery.lean(),
      NonTeacher.countDocuments(query),
    ]);

    const safeStaff = email
      ? staff.map((s) => sanitizeNonTeacherDetail(s, viewer))
      : staff.map((s) => sanitizeNonTeacherListItem(s, viewer));

    return NextResponse.json({
      staff: safeStaff,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('Error fetching non-teachers:', err);
    return NextResponse.json(
      { error: 'Failed to fetch non-teachers' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const body = await req.json();
    await dbConnect();

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      NON_TEACHER_CREATE_ALLOWED_FIELDS
    );

    const imageValidation = validateAndNormalizeImageFields(safeData, ['photoUrl']);
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(
      safeData,
      ['resumeLink', 'introVideoLink'],
      ['socialLinks']
    );
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    const rawName = typeof safeData.name === 'string' ? safeData.name.trim() : '';
    if (!rawName) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    const rawEmail =
      user.role === 'admin' && typeof safeData.email === 'string' && safeData.email.trim()
        ? safeData.email
        : user.email || (typeof safeData.email === 'string' ? safeData.email : '');

    if (!rawEmail || typeof rawEmail !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const email = rawEmail.trim().toLowerCase();

    let slug = slugify(rawName, { lower: true, strict: true }) || 'staff';
    let slugExists = await NonTeacher.findOne({ slug });
    let counter = 1;
    while (slugExists) {
      slug = `${slugify(rawName, { lower: true, strict: true }) || 'staff'}-${counter}`;
      slugExists = await NonTeacher.findOne({ slug });
      counter++;
    }

    const newStaff = await NonTeacher.create({
      ...safeData,
      email,
      slug,
      isVerified: false,
    });

    await upgradeUserRoleSafely(user.id, 'non-teacher');

    return NextResponse.json(newStaff, { status: 201 });
  } catch (err) {
    console.error('Error creating non-teacher:', err);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
