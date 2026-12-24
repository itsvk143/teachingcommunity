import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import { pickAllowedFields, requireAuth } from '@/lib/security';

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
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');
    const role = searchParams.get('role');

    const query: Record<string, string> = {};
    if (email) query.userEmail = email;
    if (role) query.role = role;

    const posts = await HomeTuition.find(query).sort({ createdAt: -1 });

    return NextResponse.json(posts);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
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
      userEmail
    });

    return NextResponse.json(newPost, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
