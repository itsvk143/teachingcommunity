import {
  isDataUriOrBase64Image,
  isValidImageInput,
  MAX_IMAGE_URL_LENGTH,
  normalizeImageUrl,
} from '@/lib/imageUtils';

export type MediaStorageProvider = 'external-url' | 'cloudinary' | 'r2' | 's3';

export interface MediaUploadRequest {
  fileName: string;
  contentType: string;
  byteLength: number;
  folder?: string;
}

export interface MediaStorageSignResult {
  provider: MediaStorageProvider;
  uploadUrl: string;
  publicUrl: string;
  method: 'PUT' | 'POST';
  headers?: Record<string, string>;
  expiresAt: string;
}

export interface MediaStorageAdapter {
  readonly provider: MediaStorageProvider;
  isConfigured(): boolean;
  validateReference(url: unknown): { ok: true; normalizedUrl: string | null } | { ok: false; error: string };
  createSignedUpload?(request: MediaUploadRequest): Promise<MediaStorageSignResult>;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const MAX_MEDIA_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB cap for external object uploads

export function detectConfiguredMediaProvider(): MediaStorageProvider {
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
    return 'cloudinary';
  }
  if (process.env.R2_BUCKET && process.env.R2_PUBLIC_BASE_URL) {
    return 'r2';
  }
  if (process.env.S3_MEDIA_BUCKET && process.env.S3_MEDIA_PUBLIC_BASE_URL) {
    return 's3';
  }
  return 'external-url';
}

export function validateExternalMediaReference(
  rawUrl: unknown
): { ok: true; normalizedUrl: string | null } | { ok: false; error: string } {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return { ok: true, normalizedUrl: null };
  }

  if (typeof rawUrl !== 'string') {
    return { ok: false, error: 'Image URL must be a string' };
  }

  if (isDataUriOrBase64Image(rawUrl)) {
    return {
      ok: false,
      error: 'Base64 and data-URI image payloads cannot be stored in MongoDB',
    };
  }

  if (rawUrl.trim().length > MAX_IMAGE_URL_LENGTH) {
    return {
      ok: false,
      error: `Image URL exceeds maximum length of ${MAX_IMAGE_URL_LENGTH} characters`,
    };
  }

  if (!isValidImageInput(rawUrl)) {
    return { ok: false, error: 'Invalid or unsafe image URL format' };
  }

  return { ok: true, normalizedUrl: normalizeImageUrl(rawUrl) };
}

class ExternalUrlMediaAdapter implements MediaStorageAdapter {
  readonly provider: MediaStorageProvider;

  constructor(provider: MediaStorageProvider = 'external-url') {
    this.provider = provider;
  }

  isConfigured(): boolean {
    return true;
  }

  validateReference(url: unknown) {
    return validateExternalMediaReference(url);
  }

  async createSignedUpload(request: MediaUploadRequest): Promise<MediaStorageSignResult> {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(request.contentType)) {
      throw new Error(`Unsupported media MIME type: ${request.contentType}`);
    }
    if (request.byteLength <= 0 || request.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
      throw new Error(`Media upload size must be between 1 and ${MAX_MEDIA_UPLOAD_BYTES} bytes`);
    }

    throw new Error(
      `Direct binary upload is not enabled for provider "${this.provider}". Configure Cloudinary/R2/S3 credentials or submit a verified HTTPS image URL.`
    );
  }
}

export function getMediaStorageAdapter(): MediaStorageAdapter {
  const provider = detectConfiguredMediaProvider();
  return new ExternalUrlMediaAdapter(provider);
}
