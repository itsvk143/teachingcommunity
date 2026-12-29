import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import NonTeacher from '@/model/NonTeacher';
import {
  isOwnerOrAdmin,
  pickAllowedFields,
  requireAuth,
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess, sanitizeNonTeacherDetail } from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';

const NON_TEACHER_ALLOWED_FIELDS = [
  'name',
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid Non-Teacher ID' }, { status: 400 });
    }

    await dbConnect();
    const viewer = await getViewerAccess();
    const staff = await NonTeacher.findById(id).lean();
    if (!staff) {
      return NextResponse.json({ error: 'Non-Teacher not found' }, { status: 404 });
    }
    return NextResponse.json(sanitizeNonTeacherDetail(staff, viewer));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch details' }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid Non-Teacher ID' }, { status: 400 });
    }

    await dbConnect();
    const existingStaff = await NonTeacher.findById(id);
    if (!existingStaff) {
      return NextResponse.json({ error: 'Non-Teacher not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: existingStaff.email })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...NON_TEACHER_ALLOWED_FIELDS, 'isVerified', 'email']
      : NON_TEACHER_ALLOWED_FIELDS;

    const safeUpdate = pickAllowedFields<Record<string, unknown>>(body, allowedFields);

    const imageValidation = validateAndNormalizeImageFields(safeUpdate, ['photoUrl']);
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(
      safeUpdate,
      ['resumeLink', 'introVideoLink'],
      ['socialLinks']
    );
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    const updatedStaff = await NonTeacher.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedStaff);
  } catch (err) {
    console.error('Update error:', err);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid Non-Teacher ID' }, { status: 400 });
    }

    await dbConnect();
    const existingStaff = await NonTeacher.findById(id);
    if (!existingStaff) {
      return NextResponse.json({ error: 'Non-Teacher not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: existingStaff.email })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await NonTeacher.findByIdAndDelete(id);
    return NextResponse.json({ message: 'Deleted successfully' });
  } catch {
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
