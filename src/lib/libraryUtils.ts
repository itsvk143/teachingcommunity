import {
  isDataUriOrBase64Image,
  isValidImageInput,
  MAX_IMAGE_URL_LENGTH,
} from '@/lib/imageUtils';

export function validateLibraryResourceUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_URL_LENGTH || isDataUriOrBase64Image(trimmed)) {
    return null;
  }
  if (trimmed.startsWith('/')) {
    return isValidImageInput(trimmed) ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return isValidImageInput(trimmed) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function serializeLibraryResource(
  doc: Record<string, unknown>,
  viewerUserId?: string
) {
  const upvotes = Array.isArray(doc.upvotes) ? doc.upvotes.map(String) : [];
  const hasUpvoted = Boolean(viewerUserId && upvotes.includes(String(viewerUserId)));
  const upvoteCount =
    typeof doc.upvoteCount === 'number' ? doc.upvoteCount : upvotes.length;

  return {
    _id: String(doc._id),
    title: doc.title || '',
    description: doc.description || '',
    subject: doc.subject || '',
    exam: doc.exam || '',
    classLevel: doc.classLevel || '',
    resourceType: doc.resourceType || 'PDF Notes',
    url: doc.url || '',
    isApproved: doc.isApproved !== false,
    submittedBy: doc.submittedBy ? String(doc.submittedBy) : '',
    submittedByName: doc.submittedByName || 'Educator',
    upvoteCount,
    hasUpvoted,
    createdAt: doc.createdAt,
  };
}
