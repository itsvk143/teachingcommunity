import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/security';
import { checkEndpointRateLimit, getClientIp } from '@/lib/privacy';
import { checkDuplicateTeacherProfile } from '@/lib/resume/resumeDuplicateDetector';
import { validateTeacherSupplementalFields, validateWorkHistory } from '@/lib/teacherProfileUtils';
import { normalizeLanguagesInput } from '@/utils/locations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const actorKey = user.id || user.email || getClientIp(req);
    if (!checkEndpointRateLimit(`resume_validate:${actorKey}`, 30, 60_000)) {
      return NextResponse.json(
        { error: 'Too many validation requests. Please try again shortly.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    const fieldErrors: Record<string, string> = {};
    const warnings: string[] = [];

    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const phone = typeof payload.phone === 'string' ? payload.phone.replace(/\D/g, '') : '';
    const whatsapp = typeof payload.whatsapp === 'string' ? payload.whatsapp.replace(/\D/g, '') : '';

    if (email && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
      fieldErrors.email = 'Please enter a valid email address.';
    }
    if (phone && !/^[0-9]{10}$/.test(phone)) {
      fieldErrors.phone = 'Mobile number must be exactly 10 digits.';
    }
    if (whatsapp && !/^[0-9]{10}$/.test(whatsapp)) {
      fieldErrors.whatsapp = 'WhatsApp number must be exactly 10 digits.';
    }

    if (payload.experience !== undefined && payload.experience !== '') {
      const expNum = Number(payload.experience);
      if (!Number.isFinite(expNum) || expNum < 0 || expNum > 60) {
        fieldErrors.experience = 'Experience must be between 0 and 60 years.';
      }
    }

    if (payload.workHistory !== undefined) {
      const workRes = validateWorkHistory(payload.workHistory);
      if (!workRes.ok) {
        fieldErrors.workHistory = workRes.error;
      }
    }

    const supplementalRes = validateTeacherSupplementalFields(payload);
    if (!supplementalRes.ok) {
      fieldErrors.supplemental = supplementalRes.error;
    }

    if (payload.languages !== undefined) {
      const normalizedLangs = normalizeLanguagesInput(payload.languages);
      if (normalizedLangs.length === 0) {
        warnings.push('Please ensure at least one language known is selected before submission.');
      }
    }

    const duplicates = await checkDuplicateTeacherProfile({
      sessionUserEmail: user.email,
      candidateEmail: email || null,
      candidatePhone: phone || null,
      candidateWhatsapp: whatsapp || null,
      candidateName: name || null,
    });

    if (duplicates.hasDuplicateProfile) {
      warnings.push(...duplicates.reasons);
    }

    return NextResponse.json(
      {
        valid: Object.keys(fieldErrors).length === 0,
        fieldErrors,
        warnings,
        duplicates: {
          ...duplicates,
          duplicateResumeInSession: false,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    console.error('POST /api/teacher/resume/validate failed:', (err as Error)?.name || 'UnknownError');
    return NextResponse.json(
      { error: 'Validation check failed.' },
      { status: 500 }
    );
  }
}
