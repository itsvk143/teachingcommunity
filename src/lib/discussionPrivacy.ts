import { canRoleAccessDiscussionCategory } from '@/lib/discussionCategories';
import { DISCUSSION_LIMITS } from '@/lib/discussionLimits';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import type { SessionUser } from '@/lib/security';
import { DISCUSSION_REPORT_REASONS } from '@/model/Discussion';

export { DISCUSSION_LIMITS };

export type DiscussionRateAction = keyof typeof DISCUSSION_LIMITS.RATE_LIMITS;

export interface DiscussionViewer {
  userId: string;
  role: string;
  isAuthenticated: boolean;
  isSuspended: boolean;
  isAdmin: boolean;
}

export function buildDiscussionViewer(
  user: SessionUser | null | undefined,
  isSuspended = false
): DiscussionViewer {
  const userId = user?.id ? String(user.id) : '';
  const role = typeof user?.role === 'string' && user.role ? user.role : 'user';
  const isAuthenticated = Boolean(user && userId);
  return {
    userId,
    role,
    isAuthenticated,
    isSuspended: Boolean(isSuspended),
    isAdmin: isAuthenticated && !isSuspended && role === 'admin',
  };
}

export async function enforceDiscussionRateLimit(
  action: DiscussionRateAction,
  req: Request,
  userId?: string | null
): Promise<boolean> {
  const config = DISCUSSION_LIMITS.RATE_LIMITS[action];
  const actorKey =
    userId && String(userId).trim() ? String(userId).trim() : getRequestClientIp(req);
  const res = await checkSharedRateLimitWithMeta(
    `discussion:${action}:${actorKey}`,
    config.maxRequests,
    config.windowMs
  );
  return res.allowed;
}

export function rateLimitExceededResponse(
  action: DiscussionRateAction,
  message = 'Too many requests. Please wait a moment and try again.'
) {
  const retryAfter = Math.ceil(DISCUSSION_LIMITS.RATE_LIMITS[action].windowMs / 1000);
  return {
    status: 429 as const,
    body: { error: message, retryAfterSeconds: retryAfter },
    headers: { 'Retry-After': String(retryAfter) },
  };
}

export function parseBoundedPagination(
  rawPage: string | null,
  rawLimit: string | null,
  defaultLimit: number = DISCUSSION_LIMITS.DEFAULT_PAGE_SIZE,
  maxLimit: number = DISCUSSION_LIMITS.MAX_PAGE_SIZE
): { page: number; limit: number; skip: number } {
  const parsedPage = rawPage ? Number(rawPage) : 1;
  const parsedLimit = rawLimit ? Number(rawLimit) : defaultLimit;

  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const limit =
    Number.isInteger(parsedLimit) && parsedLimit >= 1
      ? Math.min(parsedLimit, maxLimit)
      : defaultLimit;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export async function parseJsonBodyWithLimit(
  req: Request,
  maxBytes: number
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string }
> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
  }

  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body.' };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload is too large.' };
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: 'Request body is required.' };
  }

  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'Invalid JSON object.' };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}

export function validateDiscussionCreatePayload(
  data: Record<string, unknown>
):
  | { ok: true; title: string; content: string; category: string }
  | { ok: false; error: string } {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const content = typeof data.content === 'string' ? data.content.trim() : '';
  const category = typeof data.category === 'string' ? data.category.trim() : '';

  if (!title || !content || !category) {
    return { ok: false, error: 'Title, content, and category are required.' };
  }
  if (
    title.length < DISCUSSION_LIMITS.MIN_TITLE_LENGTH ||
    title.length > DISCUSSION_LIMITS.MAX_TITLE_LENGTH
  ) {
    return {
      ok: false,
      error: `Title must be between ${DISCUSSION_LIMITS.MIN_TITLE_LENGTH} and ${DISCUSSION_LIMITS.MAX_TITLE_LENGTH} characters.`,
    };
  }
  if (
    content.length < DISCUSSION_LIMITS.MIN_CONTENT_LENGTH ||
    content.length > DISCUSSION_LIMITS.MAX_CONTENT_LENGTH
  ) {
    return {
      ok: false,
      error: `Content must be between ${DISCUSSION_LIMITS.MIN_CONTENT_LENGTH} and ${DISCUSSION_LIMITS.MAX_CONTENT_LENGTH} characters.`,
    };
  }

  return { ok: true, title, content, category };
}

export function validateDiscussionEditPayload(
  data: Record<string, unknown>
):
  | { ok: true; title?: string; content?: string }
  | { ok: false; error: string } {
  const hasTitle = Object.prototype.hasOwnProperty.call(data, 'title') && data.title !== undefined;
  const hasContent = Object.prototype.hasOwnProperty.call(data, 'content') && data.content !== undefined;

  if (!hasTitle && !hasContent) {
    return { ok: false, error: 'At least title or content must be provided.' };
  }

  const result: { title?: string; content?: string } = {};

  if (hasTitle) {
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (
      !title ||
      title.length < DISCUSSION_LIMITS.MIN_TITLE_LENGTH ||
      title.length > DISCUSSION_LIMITS.MAX_TITLE_LENGTH
    ) {
      return {
        ok: false,
        error: `Title must be between ${DISCUSSION_LIMITS.MIN_TITLE_LENGTH} and ${DISCUSSION_LIMITS.MAX_TITLE_LENGTH} characters.`,
      };
    }
    result.title = title;
  }

  if (hasContent) {
    const content = typeof data.content === 'string' ? data.content.trim() : '';
    if (
      !content ||
      content.length < DISCUSSION_LIMITS.MIN_CONTENT_LENGTH ||
      content.length > DISCUSSION_LIMITS.MAX_CONTENT_LENGTH
    ) {
      return {
        ok: false,
        error: `Content must be between ${DISCUSSION_LIMITS.MIN_CONTENT_LENGTH} and ${DISCUSSION_LIMITS.MAX_CONTENT_LENGTH} characters.`,
      };
    }
    result.content = content;
  }

  return { ok: true, ...result };
}

export function validateDiscussionReplyPayload(
  data: Record<string, unknown>
): { ok: true; content: string } | { ok: false; error: string } {
  const content = typeof data.content === 'string' ? data.content.trim() : '';
  if (!content) {
    return { ok: false, error: 'Reply content is required.' };
  }
  if (
    content.length < DISCUSSION_LIMITS.MIN_REPLY_LENGTH ||
    content.length > DISCUSSION_LIMITS.MAX_REPLY_LENGTH
  ) {
    return {
      ok: false,
      error: `Reply must be between ${DISCUSSION_LIMITS.MIN_REPLY_LENGTH} and ${DISCUSSION_LIMITS.MAX_REPLY_LENGTH} characters.`,
    };
  }
  return { ok: true, content };
}

export function validateReportPayload(
  data: Record<string, unknown>
):
  | { ok: true; reason: (typeof DISCUSSION_REPORT_REASONS)[number]; details: string }
  | { ok: false; error: string } {
  const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
  const details = typeof data.details === 'string' ? data.details.trim() : '';

  if (!(DISCUSSION_REPORT_REASONS as readonly string[]).includes(reason)) {
    return { ok: false, error: 'Please select a valid report reason.' };
  }
  if (details.length > DISCUSSION_LIMITS.MAX_REPORT_DETAILS_LENGTH) {
    return {
      ok: false,
      error: `Report details cannot exceed ${DISCUSSION_LIMITS.MAX_REPORT_DETAILS_LENGTH} characters.`,
    };
  }

  return {
    ok: true,
    reason: reason as (typeof DISCUSSION_REPORT_REASONS)[number],
    details,
  };
}

function toPlainObject(doc: unknown): Record<string, unknown> {
  if (!doc || typeof doc !== 'object') return {};
  const candidate = doc as { toObject?: () => Record<string, unknown> };
  const raw = typeof candidate.toObject === 'function' ? candidate.toObject() : (doc as Record<string, unknown>);
  return JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
}

function computeVoteSummary(
  upvotesRaw: unknown,
  downvotesRaw: unknown,
  viewerUserId: string
): { upvoteCount: number; downvoteCount: number; userVote: 'upvote' | 'downvote' | null } {
  const upvotes = Array.isArray(upvotesRaw) ? upvotesRaw.map(String) : [];
  const downvotes = Array.isArray(downvotesRaw) ? downvotesRaw.map(String) : [];
  let userVote: 'upvote' | 'downvote' | null = null;
  if (viewerUserId) {
    if (upvotes.includes(viewerUserId)) userVote = 'upvote';
    else if (downvotes.includes(viewerUserId)) userVote = 'downvote';
  }
  return {
    upvoteCount: upvotes.length,
    downvoteCount: downvotes.length,
    userVote,
  };
}

export function serializeDiscussionReply(
  replyDoc: unknown,
  threadAuthorId: string,
  viewer: DiscussionViewer,
  canAccessCategory: boolean
): Record<string, unknown> {
  const raw = toPlainObject(replyDoc);
  const replyAuthorId = raw.authorId ? String(raw.authorId) : '';
  const isAuthor = Boolean(viewer.isAuthenticated && viewer.userId && replyAuthorId && replyAuthorId === viewer.userId);
  const isOp = Boolean(threadAuthorId && replyAuthorId && replyAuthorId === threadAuthorId);
  const { upvoteCount, downvoteCount, userVote } = computeVoteSummary(
    raw.upvotes,
    raw.downvotes,
    viewer.userId
  );

  const canAct = Boolean(viewer.isAuthenticated && !viewer.isSuspended && viewer.role !== 'user' && canAccessCategory);

  const result: Record<string, unknown> = {
    _id: raw._id,
    content: typeof raw.content === 'string' ? raw.content : '',
    authorName: typeof raw.authorName === 'string' && raw.authorName.trim() ? raw.authorName.trim() : 'Anonymous',
    authorRole: typeof raw.authorRole === 'string' && raw.authorRole.trim() ? raw.authorRole.trim() : 'user',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt || raw.createdAt,
    isEdited: Boolean(raw.isEdited),
    ...(raw.editedAt ? { editedAt: raw.editedAt } : {}),
    upvoteCount,
    downvoteCount,
    userVote,
    isAuthor,
    isOp,
    permissions: {
      canEdit: Boolean(isAuthor && !viewer.isSuspended),
      canDelete: Boolean(viewer.isAdmin || (isAuthor && !viewer.isSuspended)),
      canVote: canAct,
      canReport: Boolean(canAct && !isAuthor),
      canModerate: Boolean(viewer.isAdmin),
    },
  };

  if (viewer.isAdmin && !isAuthor && replyAuthorId) {
    result.moderationTargetId = replyAuthorId;
  }

  return result;
}

export function serializeDiscussionSummary(
  doc: unknown,
  viewer: DiscussionViewer
): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const category = typeof raw.category === 'string' ? raw.category : 'General';
  const canAccessCategory = canRoleAccessDiscussionCategory(viewer.role, category);
  const threadAuthorId = raw.authorId ? String(raw.authorId) : '';
  const isAuthor = Boolean(viewer.isAuthenticated && viewer.userId && threadAuthorId && threadAuthorId === viewer.userId);
  const { upvoteCount, downvoteCount, userVote } = computeVoteSummary(
    raw.upvotes,
    raw.downvotes,
    viewer.userId
  );
  const replyCount = Array.isArray(raw.replies)
    ? raw.replies.length
    : typeof raw.replyCount === 'number'
      ? raw.replyCount
      : 0;

  const canAct = Boolean(viewer.isAuthenticated && !viewer.isSuspended && viewer.role !== 'user' && canAccessCategory);

  const result: Record<string, unknown> = {
    _id: raw._id,
    title: typeof raw.title === 'string' ? raw.title : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    category,
    authorName: typeof raw.authorName === 'string' && raw.authorName.trim() ? raw.authorName.trim() : 'Anonymous',
    authorRole: typeof raw.authorRole === 'string' && raw.authorRole.trim() ? raw.authorRole.trim() : 'user',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt || raw.createdAt,
    isEdited: Boolean(raw.isEdited),
    ...(raw.editedAt ? { editedAt: raw.editedAt } : {}),
    replyCount,
    upvoteCount,
    downvoteCount,
    userVote,
    isAuthor,
    permissions: {
      canEdit: Boolean(isAuthor && !viewer.isSuspended),
      canDelete: Boolean(viewer.isAdmin || (isAuthor && !viewer.isSuspended)),
      canReply: canAct,
      canVote: canAct,
      canReport: Boolean(canAct && !isAuthor),
      canModerate: Boolean(viewer.isAdmin),
    },
  };

  if (viewer.isAdmin && !isAuthor && threadAuthorId) {
    result.moderationTargetId = threadAuthorId;
  }

  return result;
}

export function serializeDiscussionDetail(
  doc: unknown,
  viewer: DiscussionViewer,
  replyPagination?: { page: number; limit: number; skip: number }
): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const summary = serializeDiscussionSummary(raw, viewer);
  const category = typeof raw.category === 'string' ? raw.category : 'General';
  const canAccessCategory = canRoleAccessDiscussionCategory(viewer.role, category);
  const threadAuthorId = raw.authorId ? String(raw.authorId) : '';
  const allReplies = Array.isArray(raw.replies) ? raw.replies : [];
  const hasServerPreSlicedCount = typeof raw.replyCount === 'number' && Number.isFinite(raw.replyCount);
  const totalReplies = hasServerPreSlicedCount ? (raw.replyCount as number) : allReplies.length;

  let slicedReplies = allReplies;
  let repliesPaginationMeta:
    | {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      }
    | undefined;

  if (replyPagination) {
    // Support both pre-sliced MongoDB $slice docs (with numeric replyCount) and full in-memory docs
    const alreadySliced = hasServerPreSlicedCount && allReplies.length <= replyPagination.limit && (replyPagination.skip > 0 || totalReplies > allReplies.length);
    slicedReplies = alreadySliced
      ? allReplies
      : allReplies.slice(replyPagination.skip, replyPagination.skip + replyPagination.limit);
    const totalPages = Math.max(1, Math.ceil(totalReplies / replyPagination.limit));
    repliesPaginationMeta = {
      page: replyPagination.page,
      limit: replyPagination.limit,
      total: totalReplies,
      totalPages,
      hasNextPage: replyPagination.page < totalPages,
      hasPreviousPage: replyPagination.page > 1,
    };
  }

  const replies = slicedReplies.map((reply) =>
    serializeDiscussionReply(reply, threadAuthorId, viewer, canAccessCategory)
  );

  return {
    ...summary,
    replyCount: totalReplies,
    replies,
    ...(repliesPaginationMeta ? { repliesPagination: repliesPaginationMeta } : {}),
  };
}

export function serializeVoteResponse(
  upvotes: unknown,
  downvotes: unknown,
  viewerUserId: string
): {
  message: string;
  upvoteCount: number;
  downvoteCount: number;
  userVote: 'upvote' | 'downvote' | null;
} {
  const { upvoteCount, downvoteCount, userVote } = computeVoteSummary(
    upvotes,
    downvotes,
    viewerUserId
  );
  return {
    message: 'Vote recorded',
    upvoteCount,
    downvoteCount,
    userVote,
  };
}
