import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import StudentProfile from '@/model/StudentProfile';
import {
  isOwnerOrAdmin,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
} from '@/lib/security';
import { checkEndpointRateLimit, getClientIp } from '@/lib/privacy';

const STUDENT_CREATE_FIELDS = [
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

export async function GET(req: Request) {
  try {
    const clientIp = getClientIp(req);
    if (!checkEndpointRateLimit(`students-get:${clientIp}`, 60, 60_000)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }
    const { user, error } = await requireAuth();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    if (email) {
      if (!isOwnerOrAdmin(user, { ownerEmail: email })) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const profile = await StudentProfile.findOne({
        userEmail: email.trim().toLowerCase(),
      });
      return NextResponse.json(profile);
    }

    if (user.role === 'admin') {
      const { page, limit, skip } = parsePagination(searchParams);

      const [profiles, total] = await Promise.all([
        StudentProfile.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit),
        StudentProfile.countDocuments({}),
      ]);

      return NextResponse.json({
        profiles,
        pagination: {
          total,
          page,
          pages: Math.ceil(total / limit),
        },
      });
    }

    return NextResponse.json(
      { error: 'Email is required or unauthorized access' },
      { status: 403 }
    );
  } catch {
    return NextResponse.json({ error: 'Failed to fetch student profiles' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    if (!user.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const normalizedEmail = user.email.trim().toLowerCase();
    const existingProfile = await StudentProfile.findOne({ userEmail: normalizedEmail });
    if (existingProfile) {
      return NextResponse.json({ error: 'Profile already exists' }, { status: 400 });
    }

    const body = await req.json();
    const safeData = pickAllowedFields<Record<string, unknown>>(body, STUDENT_CREATE_FIELDS);

    const newProfile = await StudentProfile.create({
      ...safeData,
      userEmail: normalizedEmail,
    });

    await upgradeUserRoleSafely(user.id, 'student');

    return NextResponse.json(newProfile, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create student profile' }, { status: 500 });
  }
}
