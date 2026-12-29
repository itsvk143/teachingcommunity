import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import { parsePagination, pickAllowedFields, requireAuth } from '@/lib/security';
import {
  getViewerAccess,
  sanitizeHomeTuitionRecord,
} from '@/lib/privacy';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';

const HOMETUITION_CREATE_FIELDS = [
  'name',
  'role',
  'contact',
  'location',
  'city',
  'country',
  'state',
  'subject',
  'classGrade',
  'budget',
  'description',
  'mode',
  'studentGender',
  'tuitionType',
  'tutorGenderPreference',
  'allowDirectContact',
  'contactPreference',
] as const;

export async function GET(req: Request) {
  try {
    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`hometuition-get:${clientIp}`, 60, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    await dbConnect();
    const viewer = await getViewerAccess();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');
    const role = searchParams.get('role');

    const query: Record<string, unknown> = {};
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query.userEmail = normalizedEmail;
    } else if (!viewer.isAdmin) {
      query.isApproved = { $ne: false };
    }
    if (role) query.role = role;

    const { limit, skip } = parsePagination(searchParams, 50);
    const posts = await HomeTuition.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return NextResponse.json(posts.map((p) => sanitizeHomeTuitionRecord(p, viewer)));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    const body = await req.json();

    const userEmail = user.email?.trim().toLowerCase();
    const userId = user.id;

    if (!userEmail) {
      return NextResponse.json({ error: 'Unauthorized: No email found' }, { status: 401 });
    }

    const [teacher, staff, school, coaching, parent, student] = await Promise.all([
      import('@/model/Teacher').then(m => m.default.exists({ email: userEmail })),
      import('@/model/NonTeacher').then(m => m.default.exists({ email: userEmail })),
      import('@/model/School').then(m => m.default.exists({ owner_user_id: userId })),
      import('@/model/Coaching').then(m => m.default.exists({ email: userEmail })),
      import('@/model/ParentProfile').then(m => m.default.exists({ userEmail: userEmail })),
      import('@/model/StudentProfile').then(m => m.default.exists({ userEmail: userEmail }))
    ]);

    if (!teacher && !staff && !school && !coaching && !parent && !student) {
      return NextResponse.json(
        { error: 'You must create a profile (Teacher, Staff, Parent, etc.) before posting.' },
        { status: 403 }
      );
    }

    const safeData = pickAllowedFields<Record<string, unknown>>(body, HOMETUITION_CREATE_FIELDS);

    if (!safeData.name || !safeData.contact || !safeData.location || !safeData.classGrade || !safeData.subject) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const newPost = await HomeTuition.create({
      ...safeData,
      isApproved: true,
      userEmail
    });

    return NextResponse.json(newPost, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
