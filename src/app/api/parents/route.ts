import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import ParentProfile from '@/model/ParentProfile';
import {
  isOwnerOrAdmin,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
} from '@/lib/security';
import { checkEndpointRateLimit, getClientIp } from '@/lib/privacy';

const PARENT_CREATE_FIELDS = [
  'name',
  'contact',
  'address',
  'numberOfChildren',
  'children',
  'employmentType',
  'currentCity',
  'currentCountry',
  'currentState',
  'nativeCity',
  'nativeCountry',
  'nativeState',
] as const;

export async function GET(req: Request) {
  try {
    const clientIp = getClientIp(req);
    if (!checkEndpointRateLimit(`parents-get:${clientIp}`, 60, 60_000)) {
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
      const profile = await ParentProfile.findOne({
        userEmail: email.trim().toLowerCase(),
      });
      return NextResponse.json(profile);
    }

    if (user.role === 'admin') {
      const { page, limit, skip } = parsePagination(searchParams);

      const [profiles, total] = await Promise.all([
        ParentProfile.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit),
        ParentProfile.countDocuments({}),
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
    return NextResponse.json({ error: 'Failed to fetch parent profiles' }, { status: 500 });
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
    const existingProfile = await ParentProfile.findOne({ userEmail: normalizedEmail });
    if (existingProfile) {
      return NextResponse.json({ error: 'Profile already exists' }, { status: 400 });
    }

    const body = await req.json();
    const safeData = pickAllowedFields<Record<string, unknown>>(body, PARENT_CREATE_FIELDS);

    const newProfile = await ParentProfile.create({
      ...safeData,
      userEmail: normalizedEmail,
    });

    await upgradeUserRoleSafely(user.id, 'parent');

    return NextResponse.json(newProfile, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create parent profile' }, { status: 500 });
  }
}
