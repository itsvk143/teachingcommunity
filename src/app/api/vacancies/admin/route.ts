import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Vacancy from '@/model/Vacancy';
import { parsePagination, requireAdmin } from '@/lib/security';

export async function GET(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const { page, limit, skip } = parsePagination(searchParams, 100, 200);

    const [vacancies, total] = await Promise.all([
      Vacancy.find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Vacancy.countDocuments(),
    ]);

    const pages = Math.max(1, Math.ceil(total / limit));
    if (searchParams.get('paginated') === '1') {
      return NextResponse.json({
        vacancies,
        pagination: { total, page, limit, pages },
      });
    }

    return NextResponse.json(vacancies, {
      headers: {
        'X-Total-Count': String(total),
        'X-Page': String(page),
        'X-Total-Pages': String(pages),
        'X-Limit': String(limit),
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch vacancies' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { id, ids, isApproved } = await req.json();
    const approvalValue = typeof isApproved === 'boolean' ? isApproved : true;

    if (ids && Array.isArray(ids)) {
      if (ids.some((item) => typeof item !== 'string' || !isValidObjectId(item))) {
        return NextResponse.json({ error: 'Invalid vacancy ID in list' }, { status: 400 });
      }
      await Vacancy.updateMany(
        { _id: { $in: ids } },
        { $set: { isApproved: approvalValue } }
      );
      return NextResponse.json({ success: true, count: ids.length });
    }

    if (id) {
      if (!isValidObjectId(id)) {
        return NextResponse.json({ error: 'Invalid vacancy ID' }, { status: 400 });
      }
      const updated = await Vacancy.findByIdAndUpdate(id, { isApproved: approvalValue }, { new: true });
      if (!updated) {
        return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Missing id or ids' }, { status: 400 });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: 'Failed to update vacancy' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { id } = await req.json();

    if (!id || !isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid vacancy ID' }, { status: 400 });
    }

    const deleted = await Vacancy.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete vacancy' },
      { status: 500 }
    );
  }
}
