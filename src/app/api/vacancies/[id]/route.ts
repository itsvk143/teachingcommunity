import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import User from '@/model/User';
import {
  isOwnerOrAdmin,
  pickAllowedFields,
  requireAuth,
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess } from '@/lib/privacy';

const VACANCY_ALLOWED_FIELDS = [
  'jobTitle',
  'companyName',
  'location',
  'jobType',
  'numberOfOpenings',
  'requirements',
  'selectionProcess',
  'experience',
  'stream',
  'exam',
  'salaryMin',
  'salaryMax',
  'salary',
  'description',
  'contactEmail',
  'contactPhone',
  'googleFormLink',
  'country',
  'state',
  'city',
  'subject',
  'vacancyCategory',
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: 'Invalid vacancy ID format' },
        { status: 400 }
      );
    }

    await dbConnect();
    const viewer = await getViewerAccess();

    const vacancy = await Vacancy.findById(id)
      .populate({
        path: 'postedBy',
        model: User,
        select: 'name',
      })
      .lean() as {
        isApproved?: boolean;
        postedBy?: { _id?: unknown } | string;
      } | null;

    if (!vacancy) {
      return NextResponse.json(
        { error: 'Vacancy not found' },
        { status: 404 }
      );
    }

    const posterId =
      vacancy.postedBy && typeof vacancy.postedBy === 'object' && '_id' in vacancy.postedBy
        ? String(vacancy.postedBy._id)
        : vacancy.postedBy
          ? String(vacancy.postedBy)
          : '';
    const canViewUnapproved =
      vacancy.isApproved !== false ||
      viewer.isAdmin ||
      (viewer.isAuthenticated && !viewer.isSuspended && Boolean(viewer.user?.id) && posterId === String(viewer.user?.id));

    if (!canViewUnapproved) {
      return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
    }

    return NextResponse.json(vacancy);
  } catch (err) {
    console.error('Error fetching vacancy:', err);
    return NextResponse.json(
      { error: 'Failed to fetch vacancy' },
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

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid vacancy ID' }, { status: 400 });
    }

    await dbConnect();
    const existingVacancy = await Vacancy.findById(id);
    if (!existingVacancy) {
      return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerId: existingVacancy.postedBy })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...VACANCY_ALLOWED_FIELDS, 'isApproved']
      : VACANCY_ALLOWED_FIELDS;

    const safeUpdate = pickAllowedFields<Record<string, unknown>>(body, allowedFields);

    const urlValidation = validateExternalUrlFields(safeUpdate, ['googleFormLink']);
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    // Validation for India
    if (safeUpdate.country === 'India' && (!safeUpdate.city || !safeUpdate.state)) {
      return NextResponse.json(
        { error: 'City and State are required for vacancies in India' },
        { status: 400 }
      );
    }

    if (typeof safeUpdate.city === 'string' && typeof safeUpdate.state === 'string' && safeUpdate.city && safeUpdate.state) {
      const area = typeof safeUpdate.location === 'string' ? safeUpdate.location : '';
      if (area && !area.toLowerCase().includes(safeUpdate.city.toLowerCase())) {
        safeUpdate.location = `${area}, ${safeUpdate.city}, ${safeUpdate.state}`;
      } else if (!area) {
        safeUpdate.location = `${safeUpdate.city}, ${safeUpdate.state}`;
      }
    }

    const updatedVacancy = await Vacancy.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedVacancy);
  } catch (err) {
    console.error('Error updating vacancy:', err);
    return NextResponse.json(
      { error: 'Failed to update vacancy' },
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
      return NextResponse.json({ error: 'Invalid vacancy ID' }, { status: 400 });
    }

    await dbConnect();
    const existingVacancy = await Vacancy.findById(id);
    if (!existingVacancy) {
      return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerId: existingVacancy.postedBy })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await Vacancy.findByIdAndDelete(id);
    return NextResponse.json({ success: true, message: 'Vacancy deleted successfully' });
  } catch (err) {
    console.error('Error deleting vacancy:', err);
    return NextResponse.json(
      { error: 'Failed to delete vacancy' },
      { status: 500 }
    );
  }
}
