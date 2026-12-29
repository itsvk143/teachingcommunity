import { isValidObjectId } from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Message, { IMessage } from '@/model/Message';
import { getServerSession, type AuthOptions } from 'next-auth';
import { authOptions } from '@/lib/auth';
import Coaching from '@/model/Coaching';
import School from '@/model/School';
import Consultant from '@/model/Consultant';
import ParentProfile from '@/model/ParentProfile';
import StudentProfile from '@/model/StudentProfile';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import { checkUserSuspension } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';

/* =======================================
   GET: Fetch all messages for the recipient
======================================= */
export async function GET() {
    try {
        const session = await getServerSession(authOptions as AuthOptions);
        const sessionUser = session?.user as { id?: string; email?: string | null } | undefined;
        const rawEmail = typeof sessionUser?.email === 'string' ? sessionUser.email.trim() : '';
        const normalizedEmail = rawEmail.toLowerCase();

        if (!sessionUser || !normalizedEmail) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await dbConnect();
        const suspension = await checkUserSuspension(sessionUser.id, normalizedEmail);
        if (suspension.suspended) {
            return NextResponse.json(
                { error: suspension.message || 'Your account is suspended from accessing messages.' },
                { status: 403 }
            );
        }

        // Indexed lookup honoring both canonical lowercase and any unnormalized session casing
        const emailFilter = rawEmail === normalizedEmail
            ? normalizedEmail
            : { $in: [normalizedEmail, rawEmail] };

        const messages = await Message.find({ receiverEmail: emailFilter })
            .sort({ createdAt: -1 })
            .limit(100)
            .populate('senderId', 'email')
            .lean();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const formattedMessages = messages.map((msg: any) => {
            const legacyEmail = typeof msg.senderId?.email === 'string'
                ? msg.senderId.email.trim().toLowerCase()
                : undefined;

            return {
                ...msg,
                senderId: msg.senderId?._id || msg.senderId,
                senderEmail: (msg.senderEmail || legacyEmail || 'unknown@example.com').trim().toLowerCase()
            };
        });

        return NextResponse.json(formattedMessages);
    } catch (error) {
        console.error("Error fetching messages:", (error as Error).message);
        return NextResponse.json(
            { error: 'Failed to fetch messages' },
            { status: 500 }
        );
    }
}

/* =======================================
   POST: Send a message to a recipient
======================================= */
export async function POST(req: Request) {
    try {
        const clientIp = getRequestClientIp(req);
        const rate = await checkSharedRateLimitWithMeta(`messages-post:${clientIp}`, 30, 60_000);
        if (!rate.allowed) {
            return NextResponse.json(
                { error: 'Too many messages sent. Please wait.' },
                { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
            );
        }

        const session = await getServerSession(authOptions as AuthOptions);
        if (!session?.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { role, name, id, email } = session.user as { role: string; name: string; id: string; email: string };
        const normalizedUserEmail = (email || '').trim().toLowerCase();

        const allowedSenderRoles = ['coaching', 'school', 'consultant', 'admin', 'hr', 'parent', 'student'];

        const { receiverEmail: rawReceiverEmail, receiverId, receiverType, subject, content, replyToMessageId } = await req.json();

        await dbConnect();

        let receiverEmail = typeof rawReceiverEmail === 'string' ? rawReceiverEmail.trim().toLowerCase() : '';
        if (!receiverEmail && receiverId && isValidObjectId(receiverId)) {
            if (receiverType === 'non-teacher') {
                const nt = await NonTeacher.findById(receiverId).select('email').lean() as { email?: string } | null;
                receiverEmail = nt?.email?.trim().toLowerCase() || '';
            } else {
                const t = await Teacher.findById(receiverId).select('email').lean() as { email?: string } | null;
                receiverEmail = t?.email?.trim().toLowerCase() || '';
            }
        }

        if (!receiverEmail || !subject || !content) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        if (replyToMessageId !== undefined && replyToMessageId !== null && replyToMessageId !== '') {
            if (typeof replyToMessageId !== 'string' || !isValidObjectId(replyToMessageId)) {
                return NextResponse.json({ error: 'Invalid replyToMessageId' }, { status: 400 });
            }
        }

        const suspension = await checkUserSuspension(id, email);
        if (suspension.suspended) {
            return NextResponse.json(
                { error: suspension.message || 'Your account is suspended from sending messages.' },
                { status: 403 }
            );
        }

        // -------------------------------------------------------------
        // ROLE & AUTHORIZATION LOGIC
        // -------------------------------------------------------------

        let isAuthorized = allowedSenderRoles.includes(role);
        let actualSenderRole = role;

        // If not fundamentally authorized by role, check if they are replying to a message they received
        if (!isAuthorized && replyToMessageId) {
            const originalMessage = await Message.findById(replyToMessageId).lean() as unknown as IMessage;
            const origReceiverEmail = (originalMessage?.receiverEmail || '').trim().toLowerCase();

            if (originalMessage && origReceiverEmail && origReceiverEmail === normalizedUserEmail) {
                // They are the recipient of the original message, so they are allowed to reply
                isAuthorized = true;
                actualSenderRole = 'user'; // Standard teacher/user role answering back
            }
        }

        // If STILL not authorized, check if it's a generic session role but they actually own a specialized profile
        if (!isAuthorized && normalizedUserEmail) {
            const [hasCoaching, hasSchool, hasConsultant, hasParent, hasStudent] = await Promise.all([
                Coaching.exists({ email: normalizedUserEmail }),
                School.exists({ email: normalizedUserEmail }),
                Consultant.exists({ email: normalizedUserEmail }),
                ParentProfile.exists({ userEmail: normalizedUserEmail }),
                StudentProfile.exists({ userEmail: normalizedUserEmail })
            ]);

            if (hasCoaching) actualSenderRole = 'coaching';
            else if (hasSchool) actualSenderRole = 'school';
            else if (hasConsultant) actualSenderRole = 'consultant';
            else if (hasParent) actualSenderRole = 'parent';
            else if (hasStudent) actualSenderRole = 'student';

            isAuthorized = !!(hasCoaching || hasSchool || hasConsultant || hasParent || hasStudent);
        }

        if (!isAuthorized) {
            return NextResponse.json(
                { error: 'Unauthorized: You must have a registered profile to send new messages, or be replying to an existing one.' },
                { status: 403 }
            );
        }

        // -------------------------------------------------------------
        // MESSAGE CREATION
        // -------------------------------------------------------------

        const newMessage = await Message.create({
            senderId: id,
            senderRole: actualSenderRole,
            senderName: name || 'User',
            senderEmail: normalizedUserEmail, // Store normalized sender email so receiver can reply
            receiverEmail,
            subject,
            content,
            replyToMessageId: replyToMessageId || undefined
        });

        return NextResponse.json(
            { message: 'Message sent successfully', data: newMessage },
            { status: 201 }
        );
    } catch (error) {
        console.error("Error sending message:", error);
        return NextResponse.json(
            { error: 'Failed to send message' },
            { status: 500 }
        );
    }
}
