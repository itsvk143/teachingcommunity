import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Notification, { type NotificationType } from '@/model/Notification';

interface CreateNotificationInput {
  userId: unknown;
  type: NotificationType;
  title: string;
  body?: string;
  href?: string;
}

export async function createNotificationSafe({
  userId,
  type,
  title,
  body = '',
  href = '',
}: CreateNotificationInput): Promise<void> {
  try {
    const idStr = userId ? String(userId).trim() : '';
    if (!idStr || !isValidObjectId(idStr)) return;

    const cleanHref =
      typeof href === 'string' && href.trim().startsWith('/')
        ? href.trim().slice(0, 300)
        : '';

    await dbConnect();
    await Notification.create({
      userId: new mongoose.Types.ObjectId(idStr),
      type,
      title: String(title || 'Notification').trim().slice(0, 160),
      body: String(body || '').trim().slice(0, 500),
      href: cleanHref,
      isRead: false,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error('Notification dispatch failed:', err instanceof Error ? err.message : 'error');
  }
}
