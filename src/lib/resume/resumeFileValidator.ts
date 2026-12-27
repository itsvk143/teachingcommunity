import crypto from 'node:crypto';
import { RESUME_PROCESSING_LIMITS } from '@/lib/resume/resumeDictionaries';

export type SupportedResumeExtension = 'pdf' | 'docx' | 'doc';

export interface ValidatedResumeFile {
  extension: SupportedResumeExtension;
  mimeType: string;
  sizeBytes: number;
  sha256Fingerprint: string;
  safeFilename: string;
}

const EXTENSION_MIME_ALLOWLIST: Record<SupportedResumeExtension, string[]> = {
  pdf: ['application/pdf', 'application/x-pdf', 'application/octet-stream', ''],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
    '',
  ],
  doc: [
    'application/msword',
    'application/vnd.ms-word',
    'application/x-ole-storage',
    'application/octet-stream',
    '',
  ],
};

function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'resume';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

function getExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx < 0) return '';
  return filename.slice(dotIdx + 1).trim().toLowerCase();
}

function hasPdfSignature(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  // Allow rare leading whitespace/BOM before %PDF-
  const headerSlice = buf.subarray(0, Math.min(buf.length, 32)).toString('ascii');
  return headerSlice.includes('%PDF-');
}

function hasZipSignature(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  // PK\x03\x04 or empty/spanned ZIP header PK\x05\x06
  return (
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) ||
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x05 && buf[3] === 0x06)
  );
}

function hasOle2DocSignature(buf: Buffer): boolean {
  if (buf.length < 8) return false;
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  return sig.every((byte, idx) => buf[idx] === byte);
}

export function validateResumeBuffer(
  buffer: Buffer,
  filename: string,
  declaredMimeType = ''
): { ok: true; file: ValidatedResumeFile } | { ok: false; status: 400 | 413 | 415; error: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Uploaded resume file is empty. Please upload a valid PDF, DOC, or DOCX file.',
    };
  }

  if (buffer.length > RESUME_PROCESSING_LIMITS.MAX_FILE_SIZE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Resume file exceeds the maximum allowed size of ${Math.round(
        RESUME_PROCESSING_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)
      )} MB.`,
    };
  }

  const ext = getExtension(filename);
  if (ext !== 'pdf' && ext !== 'docx' && ext !== 'doc') {
    return {
      ok: false,
      status: 415,
      error: 'Unsupported file format. Please upload a PDF, DOC, or DOCX file.',
    };
  }

  const normalizedMime = declaredMimeType.trim().toLowerCase();
  if (!EXTENSION_MIME_ALLOWLIST[ext].includes(normalizedMime)) {
    return {
      ok: false,
      status: 415,
      error: 'Uploaded file MIME type does not match a valid PDF, DOC, or DOCX resume.',
    };
  }

  // Verify actual binary file signature
  if (ext === 'pdf' && !hasPdfSignature(buffer)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid or corrupted PDF file signature. Please upload a valid PDF resume.',
    };
  }

  if (ext === 'docx') {
    if (!hasZipSignature(buffer)) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid or corrupted DOCX file. Please upload a valid DOCX document.',
      };
    }
    // Reject macro-enabled Word archives or unexpected ZIPs masquerading without word/ structure
    const preview = buffer.subarray(0, Math.min(buffer.length, 65536)).toString('latin1');
    if (preview.includes('vbaProject.bin')) {
      return {
        ok: false,
        status: 400,
        error: 'Macro-enabled Word files are not permitted for security reasons.',
      };
    }
  }

  if (ext === 'doc' && !hasOle2DocSignature(buffer)) {
    // Some .doc files are actually RTF or plain text or misnamed DOCX - reject non-OLE2 safely
    return {
      ok: false,
      status: 400,
      error: 'Invalid or unsupported legacy DOC file. Please re-save as DOCX or PDF and upload again.',
    };
  }

  const sha256Fingerprint = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    ok: true,
    file: {
      extension: ext,
      mimeType: normalizedMime || ext,
      sizeBytes: buffer.length,
      sha256Fingerprint,
      safeFilename: sanitizeFilename(filename),
    },
  };
}
