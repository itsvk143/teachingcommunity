import { NextResponse } from 'next/server';
import { getServerSession, type AuthOptions } from 'next-auth';
import { isValidObjectId } from 'mongoose';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/dbConnect';
import User from '@/model/User';

export interface SessionUser {
  id: string;
  email?: string | null;
  name?: string | null;
  role?: string;
  emailVerified?: boolean;
}

const PRIVILEGED_ROLES = new Set(['admin', 'hr']);
const PROFILE_UPGRADE_ROLES = new Set([
  'teacher',
  'non-teacher',
  'coaching',
  'consultant',
  'school',
  'parent',
  'student',
]);

/**
 * Returns the authenticated session user or null.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions as AuthOptions);
  if (!session?.user) return null;
  return session.user as SessionUser;
}

/**
 * Checks whether a user is currently suspended in MongoDB.
 */
export async function checkUserSuspension(
  userId?: string | null,
  email?: string | null
): Promise<{ suspended: boolean; message?: string }> {
  await dbConnect();
  let dbUser: { isSuspended?: boolean; suspensionEndDate?: Date | string | null } | null = null;

  if (userId && isValidObjectId(userId)) {
    dbUser = (await User.findById(userId)
      .select('isSuspended suspensionEndDate')
      .lean()) as { isSuspended?: boolean; suspensionEndDate?: Date | string | null } | null;
  } else if (email) {
    dbUser = (await User.findOne({ email: email.trim().toLowerCase() })
      .select('isSuspended suspensionEndDate')
      .lean()) as { isSuspended?: boolean; suspensionEndDate?: Date | string | null } | null;
  }

  if (!dbUser?.isSuspended) {
    return { suspended: false };
  }

  if (!dbUser.suspensionEndDate) {
    return {
      suspended: true,
      message: 'Your account has been permanently suspended.',
    };
  }

  const endDate = new Date(dbUser.suspensionEndDate);
  if (new Date() < endDate) {
    return {
      suspended: true,
      message: `Your account is suspended until ${endDate.toLocaleDateString()}.`,
    };
  }

  return { suspended: false };
}

/**
 * Requires an authenticated session, optionally enforcing suspension status.
 */
export async function requireAuth(options?: {
  checkSuspension?: boolean;
}): Promise<{ user: SessionUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getSessionUser();
  if (!user || (!user.id && !user.email)) {
    return {
      user: null,
      error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (options?.checkSuspension) {
    const status = await checkUserSuspension(user.id, user.email);
    if (status.suspended) {
      return {
        user: null,
        error: NextResponse.json(
          { error: status.message || 'Account suspended' },
          { status: 403 }
        ),
      };
    }
  }

  return { user, error: null };
}

/**
 * Requires an authenticated user with the 'admin' role.
 */
export async function requireAdmin(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (user.role !== 'admin') {
    return {
      user: null,
      error: NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 }),
    };
  }
  return { user, error: null };
}

/**
 * Checks whether the session user is an admin or owns the target resource.
 * Unverified accounts (emailVerified === false) cannot claim ownership via email matching.
 */
export function isOwnerOrAdmin(
  user: SessionUser,
  ownership: { ownerId?: unknown; ownerEmail?: string | null }
): boolean {
  if (user.role === 'admin') return true;

  if (ownership.ownerId && user.id && String(ownership.ownerId) === String(user.id)) {
    return true;
  }

  if (
    user.emailVerified !== false &&
    ownership.ownerEmail &&
    user.email &&
    ownership.ownerEmail.trim().toLowerCase() === user.email.trim().toLowerCase()
  ) {
    return true;
  }

  return false;
}

/**
 * Escapes regex metacharacters and caps input length to prevent ReDoS/regex injection.
 */
export function escapeRegex(input: string, maxLength = 100): string {
  const trimmed = input.trim().slice(0, maxLength);
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Filters a request body object down to an explicit allowlist of keys.
 */
export function pickAllowedFields<T extends Record<string, unknown>>(
  body: unknown,
  allowedFields: readonly string[]
): Partial<T> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }
  const source = body as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const key of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result as Partial<T>;
}

/**
 * Escapes dynamic text for safe HTML interpolation in email templates.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates that a URL uses an explicit http or https scheme and rejects unsafe/protocol-relative inputs.
 */
export function isSafeHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || trimmed.startsWith('//')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates optional external HTTP(S) URL fields and nested link-map objects (e.g., socialLinks).
 */
export function validateExternalUrlFields(
  record: Record<string, unknown>,
  singleFields: readonly string[],
  objectMapFields: readonly string[] = []
): { ok: true } | { ok: false; field: string; error: string } {
  for (const field of singleFields) {
    const raw = record[field];
    if (raw === undefined || raw === null || raw === '') continue;
    if (typeof raw !== 'string') {
      return { ok: false, field, error: `Invalid ${field}: must be a valid http(s) URL` };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      record[field] = '';
      continue;
    }
    if (!isSafeHttpUrl(trimmed)) {
      return { ok: false, field, error: `Invalid ${field}: must be a valid http(s) URL` };
    }
    record[field] = trimmed;
  }

  for (const mapField of objectMapFields) {
    const rawMap = record[mapField];
    if (rawMap === undefined || rawMap === null) continue;
    if (typeof rawMap !== 'object' || Array.isArray(rawMap)) {
      return { ok: false, field: mapField, error: `Invalid ${mapField}: expected key-value URL object` };
    }
    const sanitizedMap: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawMap as Record<string, unknown>)) {
      if (val === undefined || val === null || val === '') {
        sanitizedMap[key] = '';
        continue;
      }
      if (typeof val !== 'string') {
        return { ok: false, field: `${mapField}.${key}`, error: `Invalid ${mapField}.${key}: must be a valid http(s) URL` };
      }
      const trimmed = val.trim();
      if (!trimmed) {
        sanitizedMap[key] = '';
        continue;
      }
      if (!isSafeHttpUrl(trimmed)) {
        return { ok: false, field: `${mapField}.${key}`, error: `Invalid ${mapField}.${key}: must be a valid http(s) URL` };
      }
      sanitizedMap[key] = trimmed;
    }
    record[mapField] = sanitizedMap;
  }

  return { ok: true };
}

/**
 * Safely upgrades a standard 'user' account to a specialized profile role.
 * Never downgrades admin/hr/existing specialized roles and never grants admin/hr.
 */
export async function upgradeUserRoleSafely(
  userId: string | undefined,
  targetRole: string
): Promise<boolean> {
  if (!userId || !isValidObjectId(userId)) return false;
  if (!PROFILE_UPGRADE_ROLES.has(targetRole) || PRIVILEGED_ROLES.has(targetRole)) {
    return false;
  }

  const res = await User.updateOne(
    { _id: userId, role: 'user' },
    { $set: { role: targetRole } }
  );
  return res.modifiedCount > 0;
}

/**
 * Safely parses bounded pagination parameters from URLSearchParams.
 */
export function parsePagination(searchParams: URLSearchParams, defaultLimit = 25, maxLimit = 100) {
  const rawPage = parseInt(searchParams.get('page') || '1', 10);
  const rawLimit = parseInt(searchParams.get('limit') || String(defaultLimit), 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
