/**
 * Shared image and URL sanitization helpers to prevent broken <img> requests,
 * oversized base64/data-URI payloads in MongoDB, and unsafe protocols.
 */

export const MAX_IMAGE_URL_LENGTH = 2048;

const GOOGLE_DRIVE_FILE_RE = /drive\.google\.com\/file\/d\/([^/]+)/i;
const GOOGLE_DRIVE_OPEN_RE = /drive\.google\.com\/open\?id=([^&]+)/i;
const GOOGLE_DRIVE_UC_RE = /drive\.google\.com\/uc\?/i;
const DATA_OR_BASE64_IMAGE_RE = /^(?:data:|blob:|javascript:|vbscript:)|;base64,/i;

export function isDataUriOrBase64Image(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  return DATA_OR_BASE64_IMAGE_RE.test(trimmed);
}

export function normalizeImageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_IMAGE_URL_LENGTH || isDataUriOrBase64Image(trimmed)) {
    return null;
  }

  // Reject obvious non-URL placeholder words like "Hhh" or "Physics terminal"
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || /\s/.test(trimmed)) return null;
    return trimmed;
  }

  const candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    return null;
  }

  // Convert Google Drive viewer links to direct embeddable image endpoints
  const fileMatch = candidate.match(GOOGLE_DRIVE_FILE_RE);
  if (fileMatch && fileMatch[1]) {
    const driveUrl = `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileMatch[1])}`;
    return driveUrl.length <= MAX_IMAGE_URL_LENGTH ? driveUrl : null;
  }

  const openMatch = candidate.match(GOOGLE_DRIVE_OPEN_RE);
  if (openMatch && openMatch[1]) {
    const driveUrl = `https://drive.google.com/uc?export=view&id=${encodeURIComponent(openMatch[1])}`;
    return driveUrl.length <= MAX_IMAGE_URL_LENGTH ? driveUrl : null;
  }

  if (GOOGLE_DRIVE_UC_RE.test(candidate)) {
    return candidate;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const serialized = parsed.toString();
    return serialized.length <= MAX_IMAGE_URL_LENGTH ? serialized : null;
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string' || /[\u0000-\u001f\u007f]/.test(rawUrl)) return false;
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_IMAGE_URL_LENGTH ||
    isDataUriOrBase64Image(trimmed) ||
    trimmed.startsWith('//')
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidImageInput(rawUrl: unknown): boolean {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return true;
  if (typeof rawUrl !== 'string') return false;
  if (rawUrl.trim().length > MAX_IMAGE_URL_LENGTH || isDataUriOrBase64Image(rawUrl)) {
    return false;
  }
  return normalizeImageUrl(rawUrl) !== null;
}

export function validateAndNormalizeImageFields(
  record: Record<string, unknown>,
  singleFields: readonly string[] = [],
  arrayFields: readonly string[] = []
): { ok: true } | { ok: false; field: string; error: string } {
  for (const field of singleFields) {
    if (record[field] === undefined) continue;
    const raw = record[field];
    if (!isValidImageInput(raw)) {
      const reason = isDataUriOrBase64Image(raw)
        ? `Invalid ${field}: base64 and data-URI payloads are not allowed`
        : typeof raw === 'string' && raw.trim().length > MAX_IMAGE_URL_LENGTH
          ? `Invalid ${field}: URL exceeds ${MAX_IMAGE_URL_LENGTH} characters`
          : `Invalid ${field} format`;
      return { ok: false, field, error: reason };
    }
    record[field] = raw ? normalizeImageUrl(raw) || '' : '';
  }

  for (const field of arrayFields) {
    if (record[field] === undefined) continue;
    const rawList = record[field];
    if (!Array.isArray(rawList)) {
      return { ok: false, field, error: `Invalid ${field} format` };
    }
    const normalized: string[] = [];
    for (const item of rawList.slice(0, 30)) {
      if (item === undefined || item === null || item === '') continue;
      if (!isValidImageInput(item)) {
        const reason = isDataUriOrBase64Image(item)
          ? `Invalid ${field}: base64 and data-URI payloads are not allowed`
          : `Invalid ${field} format`;
        return { ok: false, field, error: reason };
      }
      const nextUrl = normalizeImageUrl(item);
      if (nextUrl) normalized.push(nextUrl);
    }
    record[field] = normalized;
  }

  return { ok: true };
}
