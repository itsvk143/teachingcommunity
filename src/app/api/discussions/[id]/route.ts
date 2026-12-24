import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { getSessionUser, requireAdmin } from '@/lib/security';

function getAllowedDiscussionCategories(role?: string): string[] {
  const allowed = ['General'];
  switch (role) {
    case 'teacher':
      allowed.push('Teacher', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING');
      break;
    case 'non-teacher':
      allowed.push('Non-Teacher');
      break;
    case 'school':
      allowed.push('School');
      break;
    case 'coaching':
      allowed.push('Coaching', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING');
      break;
    case 'parent':
      allowed.push('Parents');
      break;
    case 'student':
      allowed.push('Student', 'BOARD', 'NEET', 'JEE', 'SSC', 'PSC', 'BANKING', 'OTHER');
      break;
    case 'consultant':
      allowed.push('Consultant');
      break;
  }
  return allowed;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    const userRole = sessionUser?.role;
    if (!sessionUser || userRole === 'user') {
      return NextResponse.json(
        { error: 'Unauthorized: Complete registration to view discussions.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID' }, { status: 400 });
    }

    await dbConnect();

    const discussion = (await Discussion.findById(id).lean()) as {
      category?: string;
    } | null;

    if (!discussion) {
      return NextResponse.json(
        { error: 'Discussion not found' },
        { status: 404 }
      );
    }

    if (userRole !== 'admin') {
      const allowed = getAllowedDiscussionCategories(userRole);
      if (discussion.category && !allowed.includes(discussion.category)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    return NextResponse.json(discussion);
  } catch (err) {
    console.error('Fetch Single Discussion Error:', err);
    return NextResponse.json(
      { error: 'Failed to fetch discussion' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid discussion ID' }, { status: 400 });
    }

    await dbConnect();

    const deletedThread = await Discussion.findByIdAndDelete(id);

    if (!deletedThread) {
      return NextResponse.json(
        { error: 'Discussion not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, message: 'Thread deleted successfully' });
  } catch (err) {
    console.error('Admin Delete Thread Error:', err);
    return NextResponse.json(
      { error: 'Failed to delete thread' },
      { status: 500 }
    );
  }
}
