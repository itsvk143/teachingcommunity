import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import { requireAdmin } from '@/lib/security';

export async function POST(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { orderedIds } = await req.json();

    if (
      !Array.isArray(orderedIds) ||
      orderedIds.length === 0 ||
      orderedIds.some((id) => typeof id !== 'string' || !isValidObjectId(id))
    ) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const bulkOps = orderedIds.map((id: string, index: number) => ({
      updateOne: {
        filter: { _id: id },
        update: { sequence: index + 1 },
      },
    }));

    await Teacher.bulkWrite(bulkOps);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Reorder error:', err);
    return NextResponse.json(
      { error: 'Failed to save sequence' },
      { status: 500 }
    );
  }
}
