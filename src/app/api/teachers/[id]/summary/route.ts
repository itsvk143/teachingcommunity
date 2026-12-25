import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import { isOwnerOrAdmin, requireAuth } from '@/lib/security';
import { checkEndpointRateLimit, getClientIp } from '@/lib/privacy';
import {
  computeSummarySourceFingerprint,
  generateTeacherSummaryDraft,
  type SummaryMode,
  type TeacherSummaryInput,
} from '@/lib/teacherSummary';

const ALLOWED_MODES = new Set<SummaryMode>(['auto', 'manual', 'hybrid']);
const MAX_SUMMARY_LENGTH = 4000;

interface TeacherSummaryDoc extends TeacherSummaryInput {
  _id: unknown;
  email?: string;
  about?: string;
  aboutDraft?: string;
  summaryMode?: SummaryMode;
  summaryUpdatedAt?: Date;
  summarySourceFingerprint?: string;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid teacher ID format' }, { status: 400 });
    }

    const actorKey = `${user.id || 'user'}:${getClientIp(req)}`;
    if (!checkEndpointRateLimit(`teacher-summary:${actorKey}`, 30, 60_000)) {
      return NextResponse.json(
        { error: 'Too many summary requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    let body: Record<string, unknown> | null = null;
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      body = null;
    }

    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    await dbConnect();
    const teacher = (await Teacher.findById(id).lean()) as TeacherSummaryDoc | null;
    if (!teacher) {
      return NextResponse.json({ error: 'Teacher not found' }, { status: 404 });
    }

    if (!isOwnerOrAdmin(user, { ownerEmail: teacher.email })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const requestedMode =
      typeof body.mode === 'string' && ALLOWED_MODES.has(body.mode as SummaryMode)
        ? (body.mode as SummaryMode)
        : teacher.summaryMode || 'hybrid';

    const fingerprint = computeSummarySourceFingerprint(teacher);

    if (action === 'generate_draft') {
      const draft = generateTeacherSummaryDraft(teacher);
      await Teacher.findByIdAndUpdate(id, {
        $set: {
          aboutDraft: draft,
          summaryMode: requestedMode,
          summarySourceFingerprint: fingerprint,
        },
      });

      return NextResponse.json({
        draft,
        approvedSummary: teacher.about || '',
        summaryMode: requestedMode,
        summarySourceFingerprint: fingerprint,
      });
    }

    if (action === 'save_summary') {
      const rawSummary = typeof body.summary === 'string' ? body.summary.trim() : '';
      if (!rawSummary) {
        return NextResponse.json(
          { error: 'Summary text cannot be empty' },
          { status: 400 }
        );
      }
      if (rawSummary.length > MAX_SUMMARY_LENGTH) {
        return NextResponse.json(
          { error: `Summary must be ${MAX_SUMMARY_LENGTH} characters or fewer` },
          { status: 400 }
        );
      }

      const now = new Date();
      await Teacher.findByIdAndUpdate(id, {
        $set: {
          about: rawSummary,
          aboutDraft: '',
          summaryMode: requestedMode,
          summaryUpdatedAt: now,
          summarySourceFingerprint: fingerprint,
        },
      });

      return NextResponse.json({
        message: 'Professional summary saved',
        approvedSummary: rawSummary,
        summaryMode: requestedMode,
        summaryUpdatedAt: now.toISOString(),
        summarySourceFingerprint: fingerprint,
      });
    }

    if (action === 'discard_draft') {
      await Teacher.findByIdAndUpdate(id, {
        $set: { aboutDraft: '' },
      });
      return NextResponse.json({
        message: 'Draft discarded',
        approvedSummary: teacher.about || '',
      });
    }

    return NextResponse.json({ error: 'Invalid summary action' }, { status: 400 });
  } catch (err) {
    console.error('POST /api/teachers/[id]/summary error:', (err as Error).message);
    return NextResponse.json(
      { error: 'Failed to process summary request' },
      { status: 500 }
    );
  }
}
