import { after, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import Message from '@/model/Message';
import User from '@/model/User';
import { requireAuth } from '@/lib/security';
import { getViewerAccess } from '@/lib/privacy';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import { createNotificationSafe } from '@/lib/notifications';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`hometuition-enquire:${clientIp}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many enquiry requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid tuition post ID' }, { status: 400 });
    }

    await dbConnect();
    const viewer = await getViewerAccess(user);

    // Only registered educators / coaching / schools / consultants / HR / admin can send tuition enquiries
    if (!viewer.isAuthorizedEducator) {
      return NextResponse.json(
        { error: 'Only registered teachers, institutes, or recruiters can enquire on tuition requirements.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawContent = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!rawContent || rawContent.length < 5 || rawContent.length > 1500) {
      return NextResponse.json(
        { error: 'Please provide an enquiry message (5-1500 characters).' },
        { status: 400 }
      );
    }

    const post = (await HomeTuition.findById(id).lean()) as {
      _id: unknown;
      userEmail?: string;
      subject?: string;
      classGrade?: string;
      isApproved?: boolean;
    } | null;

    if (!post || !post.userEmail || post.isApproved === false) {
      return NextResponse.json({ error: 'Tuition requirement not found' }, { status: 404 });
    }

    const senderEmail = (user.email || '').trim().toLowerCase();
    if (senderEmail && senderEmail === post.userEmail.trim().toLowerCase()) {
      return NextResponse.json(
        { error: 'You cannot send an enquiry on your own tuition post.' },
        { status: 400 }
      );
    }

    const allowedMessageRoles = ['coaching', 'school', 'consultant', 'admin', 'hr', 'parent', 'student', 'user'];
    const senderRole = allowedMessageRoles.includes(user.role || '') ? (user.role as string) : 'user';

    await Message.create({
      senderId: user.id,
      senderRole,
      senderName: user.name || 'Educator',
      senderEmail,
      receiverEmail: post.userEmail.trim().toLowerCase(),
      subject: `Tuition Enquiry: ${post.subject || 'Tuition'} (${post.classGrade || ''})`.trim(),
      content: rawContent,
    });

    const ownerEmail = post.userEmail.trim().toLowerCase();
    const subjectLabel = post.subject || 'Home Tuition';
    const senderLabel = user.name || 'An educator';
    after(async () => {
      try {
        await dbConnect();
        const ownerUser = (await User.findOne({ email: ownerEmail })
          .select('_id')
          .lean()) as { _id?: unknown } | null;
        if (ownerUser?._id) {
          await createNotificationSafe({
            userId: ownerUser._id,
            type: 'tuition_enquiry',
            title: 'New Home Tuition Enquiry',
            body: `${senderLabel} enquired about your ${subjectLabel} requirement.`,
            href: `/hometuition/${id}`,
          });
        }
      } catch (err) {
        console.error('Tuition enquiry notification error:', err instanceof Error ? err.message : 'error');
      }
    });

    return NextResponse.json(
      { message: 'Enquiry sent safely to the requirement poster inbox.' },
      { status: 201 }
    );
  } catch (err) {
    console.error('Tuition enquiry error:', err);
    return NextResponse.json({ error: 'Failed to send enquiry' }, { status: 500 });
  }
}
