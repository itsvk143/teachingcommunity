/**
 * Shared image and URL sanitization helpers to prevent broken <img> requests
 * and unsafe protocols on public profiles and directories.
 */

const GOOGLE_DRIVE_FILE_RE = /drive\.google\.com\/file\/d\/([^/]+)/i;
const GOOGLE_DRIVE_OPEN_RE = /drive\.google\.com\/open\?id=([^&]+)/i;
const GOOGLE_DRIVE_UC_RE = /drive\.google\.com\/uc\?/i;

export function normalizeImageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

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
    return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileMatch[1])}`;
  }

  const openMatch = candidate.match(GOOGLE_DRIVE_OPEN_RE);
  if (openMatch && openMatch[1]) {
    return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(openMatch[1])}`;
  }

  if (GOOGLE_DRIVE_UC_RE.test(candidate)) {
    return candidate;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidImageInput(rawUrl: unknown): boolean {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return true;
  return normalizeImageUrl(rawUrl) !== null;
}
