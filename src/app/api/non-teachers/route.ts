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
} from '@/lib/security';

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
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    const query = email
      ? { email: { $regex: new RegExp(`^${escapeRegex(email, 254)}$`, 'i') } }
      : {};

    const { page, limit, skip } = parsePagination(searchParams);

    const [staff, total] = await Promise.all([
      NonTeacher.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      NonTeacher.countDocuments(query),
    ]);

    return NextResponse.json({
      staff,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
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
