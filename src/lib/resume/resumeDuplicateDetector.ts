import dbConnect from '@/lib/dbConnect';
import Teacher from '@/model/Teacher';
import { escapeRegex } from '@/lib/security';

export interface DuplicateDetectionResult {
  hasDuplicateProfile: boolean;
  reasons: string[];
  matches: {
    emailMatch: boolean;
    phoneMatch: boolean;
    nameAndPhoneMatch: boolean;
    ownProfileExists: boolean;
  };
  duplicateResumeInSession: boolean;
}

const SESSION_RESUME_HASH_TTL_MS = 30 * 60 * 1000; // 30 minutes temporary session memory
const SESSION_RESUME_FINGERPRINTS = new Map<string, { sha256: string; seenAt: number }>();

function pruneExpiredFingerprints(now: number) {
  for (const [key, entry] of SESSION_RESUME_FINGERPRINTS.entries()) {
    if (now - entry.seenAt > SESSION_RESUME_HASH_TTL_MS) {
      SESSION_RESUME_FINGERPRINTS.delete(key);
    }
  }
}

export function checkAndTrackSessionResumeFingerprint(
  actorKey: string,
  sha256Fingerprint?: string
): boolean {
  if (!sha256Fingerprint) return false;
  const now = Date.now();
  pruneExpiredFingerprints(now);

  const compositeKey = `${actorKey}:${sha256Fingerprint}`;
  const existing = SESSION_RESUME_FINGERPRINTS.get(compositeKey);
  if (existing && now - existing.seenAt <= SESSION_RESUME_HASH_TTL_MS) {
    SESSION_RESUME_FINGERPRINTS.set(compositeKey, { sha256: sha256Fingerprint, seenAt: now });
    return true;
  }

  SESSION_RESUME_FINGERPRINTS.set(compositeKey, { sha256: sha256Fingerprint, seenAt: now });
  return false;
}

function normalizeTenDigitPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length === 10 ? digits : '';
}

/**
 * Checks existing Teacher records for duplicate email, phone/whatsapp, or secondary name+phone,
 * returning ONLY boolean conflict flags and safe warnings (never exposing another teacher's PII).
 */
export async function checkDuplicateTeacherProfile(params: {
  sessionUserEmail?: string | null;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  candidateWhatsapp?: string | null;
  candidateName?: string | null;
}): Promise<Omit<DuplicateDetectionResult, 'duplicateResumeInSession'>> {
  await dbConnect();

  const normalizedSessionEmail = (params.sessionUserEmail || '').trim().toLowerCase();
  const normalizedEmail = (params.candidateEmail || '').trim().toLowerCase();
  const normalizedPhone = normalizeTenDigitPhone(params.candidatePhone);
  const normalizedWhatsapp = normalizeTenDigitPhone(params.candidateWhatsapp);
  const normalizedName = (params.candidateName || '').trim();

  const phoneCandidates = Array.from(new Set([normalizedPhone, normalizedWhatsapp].filter(Boolean)));

  const [ownDoc, emailDoc, phoneDoc, namePhoneDoc] = await Promise.all([
    normalizedSessionEmail
      ? Teacher.exists({ email: { $regex: new RegExp(`^${escapeRegex(normalizedSessionEmail, 254)}$`, 'i') } })
      : null,
    normalizedEmail && normalizedEmail !== normalizedSessionEmail
      ? Teacher.exists({ email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') } })
      : null,
    phoneCandidates.length > 0
      ? Teacher.exists({
          $or: [
            { phone: { $in: phoneCandidates } },
            { whatsapp: { $in: phoneCandidates } },
          ],
        })
      : null,
    normalizedName && phoneCandidates.length > 0
      ? Teacher.exists({
          name: { $regex: new RegExp(`^${escapeRegex(normalizedName, 100)}$`, 'i') },
          $or: [
            { phone: { $in: phoneCandidates } },
            { whatsapp: { $in: phoneCandidates } },
          ],
        })
      : null,
  ]);

  const ownProfileExists = Boolean(ownDoc);
  const emailMatch = Boolean(emailDoc) || (ownProfileExists && normalizedEmail === normalizedSessionEmail);
  const phoneMatch = Boolean(phoneDoc);
  const nameAndPhoneMatch = Boolean(namePhoneDoc);

  const reasons: string[] = [];
  if (ownProfileExists) {
    reasons.push('A teacher profile is already associated with your signed-in account.');
  } else if (emailMatch) {
    reasons.push('An existing teacher profile already uses this email address. Please sign in to that account instead of creating a duplicate.');
  }
  if (phoneMatch) {
    reasons.push('An existing teacher profile already matches this mobile/WhatsApp number.');
  }
  if (nameAndPhoneMatch) {
    reasons.push('An existing teacher profile matches this name and mobile number combination.');
  }

  return {
    hasDuplicateProfile: Boolean(ownProfileExists || emailMatch || phoneMatch || nameAndPhoneMatch),
    reasons,
    matches: {
      emailMatch,
      phoneMatch,
      nameAndPhoneMatch,
      ownProfileExists,
    },
  };
}
