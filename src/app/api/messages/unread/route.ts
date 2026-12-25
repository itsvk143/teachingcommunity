import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Message from '@/model/Message';
import { getSessionUser } from '@/lib/security';

export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    const rawEmail = typeof sessionUser?.email === 'string' ? sessionUser.email.trim() : '';
    const normalizedEmail = rawEmail.toLowerCase();

    if (!normalizedEmail) {
      return NextResponse.json({ unread: 0 });
    }

    await dbConnect();
    const emailFilter =
      rawEmail === normalizedEmail
        ? normalizedEmail
        : { $in: [normalizedEmail, rawEmail] };

    const unreadCount = await Message.countDocuments({
      receiverEmail: emailFilter,
      read: false,
    });

    return NextResponse.json({ unread: unreadCount });
  } catch (error) {
    console.error('Error fetching unread count:', (error as Error).message);
    return NextResponse.json({ unread: 0 });
  }
}
