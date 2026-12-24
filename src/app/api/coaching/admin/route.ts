
import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import { parsePagination, requireAdmin } from '@/lib/security';

export async function GET(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const { page, limit, skip } = parsePagination(searchParams);

    const [coachings, total] = await Promise.all([
      Coaching.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Coaching.countDocuments({})
    ]);

    return NextResponse.json({
      coachings,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit)
      }
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch coachings' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { id, isVerified } = await req.json();
    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }
    await dbConnect();

    const updated = await Coaching.findByIdAndUpdate(
      id,
      { is_verified: Boolean(isVerified) },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { id } = await req.json();
    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }
    await dbConnect();

    const deleted = await Coaching.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Deleted' });
  } catch {
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
