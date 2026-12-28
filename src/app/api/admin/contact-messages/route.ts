import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import ContactMessage from '@/model/ContactMessage';
import { parsePagination, requireAdmin } from '@/lib/security';

export async function GET(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const { limit, skip, page } = parsePagination(searchParams, 50, 100);

    const [inquiries, total] = await Promise.all([
      ContactMessage.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ContactMessage.countDocuments(),
    ]);

    return NextResponse.json({
      inquiries,
      pagination: {
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('Admin fetch contact inquiries error:', err);
    return NextResponse.json({ error: 'Failed to fetch contact inquiries' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = searchParams.get('id') || (typeof body?.id === 'string' ? body.id : '');

    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid inquiry ID' }, { status: 400 });
    }

    await dbConnect();
    const deleted = await ContactMessage.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Contact inquiry not found' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('Admin delete contact inquiry error:', err);
    return NextResponse.json({ error: 'Failed to delete inquiry' }, { status: 500 });
  }
}
