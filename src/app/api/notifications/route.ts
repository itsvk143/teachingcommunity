import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Notification from '@/model/Notification';
import { parsePagination, requireAuth } from '@/lib/security';

export async function GET(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    if (!isValidObjectId(user.id)) {
      return NextResponse.json({
        notifications: [],
        unreadCount: 0,
        pagination: { total: 0, page: 1, limit: 15, pages: 1 },
      });
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const countOnly = searchParams.get('countOnly') === '1';

    if (countOnly) {
      const unreadCount = await Notification.countDocuments({
        userId: user.id,
        isRead: false,
      });
      return NextResponse.json({ unreadCount });
    }

    const { page, limit, skip } = parsePagination(searchParams, 15, 50);
    const filter = { userId: user.id };

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId: user.id, isRead: false }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('GET /api/notifications error:', err);
    return NextResponse.json(
      { error: 'Failed to load notifications' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    if (!isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Invalid account' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    await dbConnect();

    if (body?.markAll === true) {
      await Notification.updateMany(
        { userId: user.id, isRead: false },
        { $set: { isRead: true } }
      );
      return NextResponse.json({ unreadCount: 0, markAll: true });
    }

    const notificationId = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!notificationId || !isValidObjectId(notificationId)) {
      return NextResponse.json(
        { error: 'Provide markAll: true or a valid notification id' },
        { status: 400 }
      );
    }

    const updated = await Notification.findOneAndUpdate(
      { _id: notificationId, userId: user.id },
      { $set: { isRead: true } },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
    }

    const unreadCount = await Notification.countDocuments({
      userId: user.id,
      isRead: false,
    });

    return NextResponse.json({ notification: updated, unreadCount });
  } catch (err) {
    console.error('PATCH /api/notifications error:', err);
    return NextResponse.json(
      { error: 'Failed to update notifications' },
      { status: 500 }
    );
  }
}
