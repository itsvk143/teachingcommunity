import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import StudentProfile from '@/model/StudentProfile';
import { isOwnerOrAdmin, pickAllowedFields, requireAuth } from '@/lib/security';

const STUDENT_ALLOWED_FIELDS = [
  'name',
  'contact',
  'address',
  'classGrade',
  'school',
  'favoriteSubjects',
  'about',
  'friendsDetails',
  'dob',
  'location',
  'country',
  'languages',
  'schoolSentiment',
  'schoolFeedback',
  'hobbies',
  'parentsDetails',
  'goals',
  'visionFiveYears',
  'visionTenYears',
  'strength',
  'weakness',
  'otherDetails',
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth();
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid profile ID' }, { status: 400 });
    }

    await dbConnect();
    const profile = await StudentProfile.findById(id);
    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: profile.userEmail })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(profile);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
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
      return NextResponse.json({ error: 'Invalid profile ID' }, { status: 400 });
    }

    await dbConnect();
    const existing = await StudentProfile.findById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: existing.userEmail })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const safeUpdate = pickAllowedFields<Record<string, unknown>>(
      body,
      STUDENT_ALLOWED_FIELDS
    );

    const updatedProfile = await StudentProfile.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedProfile);
  } catch {
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
