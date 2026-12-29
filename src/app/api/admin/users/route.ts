import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';
import { escapeRegex, parsePagination, requireAdmin } from '@/lib/security';

export async function GET(req: Request) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const role = (searchParams.get('role') || '').trim();
    const suspendedParam = searchParams.get('suspended');
    const { limit, skip, page } = parsePagination(searchParams, 50, 100);

    const query: Record<string, unknown> = {};
    if (q) {
      const re = new RegExp(escapeRegex(q, 100), 'i');
      query.$or = [{ name: re }, { email: re }];
    }
    if (role && role !== 'all') {
      query.role = role;
    }
    if (suspendedParam === 'true') {
      query.isSuspended = true;
    } else if (suspendedParam === 'false') {
      query.isSuspended = { $ne: true };
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('_id name email role isSuspended suspensionEndDate emailVerified createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(query),
    ]);

    return NextResponse.json({
      users,
      pagination: {
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('Admin fetch users error:', err);
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}
