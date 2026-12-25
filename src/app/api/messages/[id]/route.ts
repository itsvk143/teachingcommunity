import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Message from '@/model/Message';
import { checkUserSuspension, getSessionUser } from '@/lib/security';

/* =======================================
   PATCH: Mark a specific message as read
======================================= */
export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const sessionUser = await getSessionUser();
    const normalizedEmail = typeof sessionUser?.email === 'string'
      ? sessionUser.email.trim().toLowerCase()
      : '';

    if (!sessionUser || !normalizedEmail) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    if (!isValidObjectId(resolvedParams.id)) {
      return NextResponse.json({ error: 'Invalid message ID' }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(sessionUser.id, normalizedEmail);
    if (suspension.suspended) {
      return NextResponse.json(
        { error: suspension.message || 'Your account is suspended.' },
        { status: 403 }
      );
    }

    const msg = await Message.findById(resolvedParams.id);
    if (!msg) {
      return NextResponse.json({ error: 'Message not found' }, { status: 404 });
    }

    const msgReceiverNormalized = (msg.receiverEmail || '').trim().toLowerCase();
    if (msgReceiverNormalized !== normalizedEmail) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    msg.read = true;
    await msg.save();

    return NextResponse.json({ message: 'Marked as read', data: msg });
  } catch (error) {
    console.error('Error updating message:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to update message' },
      { status: 500 }
    );
  }
}

/* =======================================
   DELETE: Delete a message from the inbox
======================================= */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const sessionUser = await getSessionUser();
    const normalizedEmail = typeof sessionUser?.email === 'string'
      ? sessionUser.email.trim().toLowerCase()
      : '';

    if (!sessionUser || !normalizedEmail) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    if (!isValidObjectId(resolvedParams.id)) {
      return NextResponse.json({ error: 'Invalid message ID' }, { status: 400 });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(sessionUser.id, normalizedEmail);
    if (suspension.suspended) {
      return NextResponse.json(
        { error: suspension.message || 'Your account is suspended.' },
        { status: 403 }
      );
    }

    const msg = await Message.findById(resolvedParams.id).select('receiverEmail').lean() as { receiverEmail?: string } | null;
    if (!msg) {
      return NextResponse.json({ error: 'Message not found' }, { status: 404 });
    }

    const msgReceiverNormalized = (msg.receiverEmail || '').trim().toLowerCase();
    if (msgReceiverNormalized !== normalizedEmail) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await Message.findByIdAndDelete(resolvedParams.id);

    return NextResponse.json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Error deleting message:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to delete message' },
      { status: 500 }
    );
  }
}
