import { NextResponse } from 'next/server';
import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import {
  isOwnerOrAdmin,
  pickAllowedFields,
  requireAuth,
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess, sanitizeTeacherDetail } from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';
import { normalizeLanguagesInput } from '@/utils/locations';
import { validateTeacherSupplementalFields, validateWorkHistory } from '@/lib/teacherProfileUtils';

const TEACHER_ALLOWED_UPDATE_FIELDS = [
  'name',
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: 'Invalid teacher ID format' },
        { status: 400 }
      );
    }

    await dbConnect();
    const viewer = await getViewerAccess();

    const teacher = await Teacher.findOne({ _id: new Types.ObjectId(id) }).lean();

    if (!teacher) {
      return NextResponse.json(
        { error: 'Teacher not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(sanitizeTeacherDetail(teacher, viewer));
  } catch (err) {
    console.error('Error fetching teacher:', err);
    return NextResponse.json(
      { error: 'Failed to fetch teacher' },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    await dbConnect();
    const { id } = await params;

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: 'Invalid teacher ID format' },
        { status: 400 }
      );
    }

    const existingTeacher = await Teacher.findById(id);
    if (!existingTeacher) {
      return NextResponse.json({ error: 'Teacher not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: existingTeacher.email })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const data = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...TEACHER_ALLOWED_UPDATE_FIELDS, 'isVerified', 'email']
      : TEACHER_ALLOWED_UPDATE_FIELDS;

    const safeUpdateData = pickAllowedFields<Record<string, unknown>>(data, allowedFields);

    if (safeUpdateData.isImmediateAvailable !== undefined) {
      safeUpdateData.isImmediateAvailable = Boolean(safeUpdateData.isImmediateAvailable);
    }
    if (typeof safeUpdateData.noticePeriod === 'string') {
      safeUpdateData.noticePeriod = safeUpdateData.noticePeriod.trim().slice(0, 80);
    }

    const imageValidation = validateAndNormalizeImageFields(safeUpdateData, ['photoUrl']);
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(
      safeUpdateData,
      ['resumeLink', 'teachingVideoLink'],
      ['socialLinks']
    );
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    if (typeof safeUpdateData.email === 'string') {
      safeUpdateData.email = safeUpdateData.email.trim().toLowerCase();
    }

    for (const locKey of ['country', 'state', 'city'] as const) {
      if (safeUpdateData[locKey] !== undefined) {
        if (typeof safeUpdateData[locKey] !== 'string' || !(safeUpdateData[locKey] as string).trim()) {
          return NextResponse.json({ error: `${locKey} cannot be empty` }, { status: 400 });
        }
        safeUpdateData[locKey] = (safeUpdateData[locKey] as string).trim().slice(0, 100);
      }
    }

    if (safeUpdateData.languages !== undefined) {
      const normalizedLanguages = normalizeLanguagesInput(safeUpdateData.languages);
      if (normalizedLanguages.length === 0) {
        return NextResponse.json(
          { error: 'At least one language known is required' },
          { status: 400 }
        );
      }
      safeUpdateData.languages = normalizedLanguages;
    }

    if (safeUpdateData.workHistory !== undefined) {
      const workValidation = validateWorkHistory(safeUpdateData.workHistory);
      if (!workValidation.ok) {
        return NextResponse.json({ error: workValidation.error }, { status: 400 });
      }
      safeUpdateData.workHistory = workValidation.entries;
    }

    const supplementalValidation = validateTeacherSupplementalFields(safeUpdateData);
    if (!supplementalValidation.ok) {
      return NextResponse.json({ error: supplementalValidation.error }, { status: 400 });
    }

    const updatedTeacher = await Teacher.findByIdAndUpdate(
      id,
      { $set: safeUpdateData },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedTeacher);
  } catch (error) {
    console.error('Error updating teacher:', error);

    const err = error as { name?: string; errors?: Record<string, { message: string }> };
    if (err?.name === 'ValidationError' && err?.errors) {
      const errs = err.errors;
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: Object.keys(errs).map((field) => ({
            field,
            message: errs[field].message,
          })),
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to update teacher' },
      { status: 500 }
    );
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
      return NextResponse.json(
        { error: 'Invalid teacher ID format' },
        { status: 400 }
      );
    }

    await dbConnect();

    const existingTeacher = await Teacher.findById(id);
    if (!existingTeacher) {
      return NextResponse.json(
        { error: 'Teacher not found for deletion' },
        { status: 404 }
      );
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: existingTeacher.email })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await Teacher.findByIdAndDelete(id);

    return NextResponse.json({ message: 'Teacher deleted successfully' });
  } catch (err) {
    console.error('Error deleting teacher:', err);
    return NextResponse.json(
      { error: 'Failed to delete teacher' },
      { status: 500 }
    );
  }
}
