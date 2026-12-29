import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import { isOwnerOrAdmin, pickAllowedFields, requireAuth } from '@/lib/security';
import { getViewerAccess, isRecordOwner, sanitizeHomeTuitionRecord } from '@/lib/privacy';

const HOMETUITION_ALLOWED_FIELDS = [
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid post ID' }, { status: 400 });
    }

    await dbConnect();
    const viewer = await getViewerAccess();
    const post = await HomeTuition.findById(id).lean() as {
      isApproved?: boolean;
      userEmail?: string;
    } | null;

    if (
      !post ||
      (post.isApproved === false && !viewer.isAdmin && !isRecordOwner(viewer, post.userEmail))
    ) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    return NextResponse.json(sanitizeHomeTuitionRecord(post, viewer));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch post' }, { status: 500 });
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
      return NextResponse.json({ error: 'Invalid post ID' }, { status: 400 });
    }

    await dbConnect();
    const post = await HomeTuition.findById(id);

    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: post.userEmail })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const allowedFields =
      user.role === 'admin'
        ? [...HOMETUITION_ALLOWED_FIELDS, 'isApproved']
        : HOMETUITION_ALLOWED_FIELDS;
    const safeUpdate = pickAllowedFields<Record<string, unknown>>(
      body,
      allowedFields
    );

    const updatedPost = await HomeTuition.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedPost);
  } catch {
    return NextResponse.json({ error: 'Failed to update post' }, { status: 500 });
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
      return NextResponse.json({ error: 'Invalid post ID' }, { status: 400 });
    }

    await dbConnect();
    const post = await HomeTuition.findById(id);

    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: post.userEmail })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await post.deleteOne();

    return NextResponse.json({ message: 'Post deleted successfully' });
  } catch {
    return NextResponse.json({ error: 'Failed to delete post' }, { status: 500 });
  }
}
