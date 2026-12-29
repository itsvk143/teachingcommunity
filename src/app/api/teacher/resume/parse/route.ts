import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import {
  RESUME_PROCESSING_LIMITS,
  checkAndTrackSessionResumeFingerprint,
  checkDuplicateTeacherProfile,
  processUploadedResumeBuffer,
} from '@/lib/resume';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: Request) {
  let fileBuffer: Buffer | null = null;

  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const actorKey = user.id || user.email || getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(`resume_parse:${actorKey}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many resume uploads. Please wait a minute before trying again.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const contentLength = Number(req.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > RESUME_PROCESSING_LIMITS.MAX_FILE_SIZE_BYTES + 256 * 1024) {
      return NextResponse.json(
        { error: 'Uploaded file exceeds the 5 MB size limit.' },
        { status: 413 }
      );
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: 'Invalid upload request. Expected multipart/form-data.' },
        { status: 400 }
      );
    }

    const uploaded = formData.get('resume');
    if (!uploaded || typeof uploaded === 'string' || typeof (uploaded as File).arrayBuffer !== 'function') {
      return NextResponse.json(
        { error: 'Please select a PDF, DOC, or DOCX resume file to upload.' },
        { status: 400 }
      );
    }

    const file = uploaded as File;
    if (file.size > RESUME_PROCESSING_LIMITS.MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Resume file exceeds the maximum allowed size of 5 MB.' },
        { status: 413 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    fileBuffer = Buffer.from(arrayBuf);

    const parsed = await processUploadedResumeBuffer(
      fileBuffer,
      file.name || 'resume.pdf',
      file.type || ''
    );

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }

    const { suggestions, confidence, meta } = parsed.result;
    const duplicateResumeInSession = checkAndTrackSessionResumeFingerprint(
      actorKey,
      meta.temporaryFingerprint
    );

    const dbDuplicate = await checkDuplicateTeacherProfile({
      sessionUserEmail: user.email,
      candidateEmail: suggestions.email,
      candidatePhone: suggestions.phone,
      candidateWhatsapp: suggestions.whatsapp,
      candidateName: suggestions.name,
    });

    if (duplicateResumeInSession) {
      meta.warnings.push('This exact resume document was already uploaded during your current session.');
    }

    return NextResponse.json(
      {
        suggestions,
        confidence,
        duplicates: {
          ...dbDuplicate,
          duplicateResumeInSession,
        },
        meta,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (err) {
    console.error('POST /api/teacher/resume/parse failed:', (err as Error)?.name || 'UnknownError');
    return NextResponse.json(
      { error: 'Unable to process the uploaded resume. Please try another file or enter your details manually.' },
      { status: 500 }
    );
  } finally {
    if (fileBuffer) {
      fileBuffer.fill(0);
      fileBuffer = null;
    }
  }
}
