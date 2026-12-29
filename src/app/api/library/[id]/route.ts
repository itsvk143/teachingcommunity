import { NextResponse } from 'next/server';
import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import LibraryResource from '@/model/LibraryResource';
import { getSessionUser, isOwnerOrAdmin, requireAuth } from '@/lib/security';
import { serializeLibraryResource } from '@/lib/libraryUtils';

export async function GET(
  _req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid resource ID' }, { status: 400 });
    }

    await dbConnect();
    const sessionUser = await getSessionUser();
    const doc = (await LibraryResource.findById(id).lean()) as Record<string, unknown> | null;
    if (!doc) {
      return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    }

    const isOwner = Boolean(
      sessionUser?.id && doc.submittedBy && String(doc.submittedBy) === String(sessionUser.id)
    );
    if (doc.isApproved === false && sessionUser?.role !== 'admin' && !isOwner) {
      return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    }

    return NextResponse.json(
      serializeLibraryResource(doc, sessionUser?.id ? String(sessionUser.id) : undefined)
    );
  } catch {
    return NextResponse.json({ error: 'Failed to fetch resource' }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await props.params;
    if (!isValidObjectId(id) || !isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    await dbConnect();

    if (body?.action === 'upvote') {
      const resource = (await LibraryResource.findById(id)
        .select('isApproved upvotes')
        .lean()) as { isApproved?: boolean; upvotes?: unknown[] } | null;

      if (!resource || resource.isApproved === false) {
        return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
      }

      const userObjId = new mongoose.Types.ObjectId(user.id);
      const alreadyUpvoted = Array.isArray(resource.upvotes)
        ? resource.upvotes.some((uid) => String(uid) === String(user.id))
        : false;

      const updated = (await LibraryResource.findByIdAndUpdate(
        id,
        alreadyUpvoted
          ? { $pull: { upvotes: userObjId } }
          : { $addToSet: { upvotes: userObjId } },
        { new: true }
      ).lean()) as Record<string, unknown> | null;

      if (!updated) {
        return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
      }

      const nextCount = Array.isArray(updated.upvotes) ? updated.upvotes.length : 0;
      await LibraryResource.updateOne({ _id: id }, { $set: { upvoteCount: nextCount } });
      updated.upvoteCount = nextCount;

      return NextResponse.json({
        resource: serializeLibraryResource(updated, user.id),
      });
    }

    if (typeof body?.isApproved === 'boolean') {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
      }

      const updated = (await LibraryResource.findByIdAndUpdate(
        id,
        { $set: { isApproved: body.isApproved } },
        { new: true }
      ).lean()) as Record<string, unknown> | null;

      if (!updated) {
        return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
      }

      return NextResponse.json({
        resource: serializeLibraryResource(updated, user.id),
      });
    }

    return NextResponse.json({ error: 'Unsupported update action' }, { status: 400 });
  } catch (err) {
    console.error('PATCH /api/library/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update resource' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await props.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid resource ID' }, { status: 400 });
    }

    await dbConnect();
    const doc = (await LibraryResource.findById(id)
      .select('submittedBy')
      .lean()) as { submittedBy?: unknown } | null;

    if (!doc) {
      return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerId: doc.submittedBy })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await LibraryResource.deleteOne({ _id: id });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error('DELETE /api/library/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete resource' }, { status: 500 });
  }
}
