import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Discussion from '@/model/Discussion';
import { checkUserSuspension, escapeRegex, getSessionUser } from '@/lib/security';
import {
  canRoleAccessDiscussionCategory,
  getAllowedDiscussionCategories,
  isValidDiscussionCategory,
} from '@/lib/discussionCategories';
import {
  DISCUSSION_LIMITS,
  buildDiscussionViewer,
  enforceDiscussionRateLimit,
  parseBoundedPagination,
  parseJsonBodyWithLimit,
  rateLimitExceededResponse,
  serializeDiscussionDetail,
  serializeDiscussionSummary,
  validateDiscussionCreatePayload,
} from '@/lib/discussionPrivacy';

// GET discussions with server-side pagination, strict max limit (50), deterministic sort & allowlisted serialization
export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to view discussions.' },
        { status: 401 }
      );
    }

    const userRole = sessionUser.role;
    if (!userRole || userRole === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration to view discussions.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('list', req, sessionUser.id))) {
      const rl = rateLimitExceededResponse('list');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    await dbConnect();
    const suspension = await checkUserSuspension(sessionUser.id, sessionUser.email);
    if (suspension.suspended) {
      return NextResponse.json(
        {
          error: suspension.message || 'Your account is suspended from accessing discussions.',
          code: 'SUSPENDED',
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedCategory = searchParams.get('category')?.trim();
    const rawSearch = searchParams.get('q')?.trim() || '';
    const searchQuery = rawSearch.slice(0, DISCUSSION_LIMITS.MAX_SEARCH_QUERY_LENGTH);
    const { page, limit, skip } = parseBoundedPagination(
      searchParams.get('page'),
      searchParams.get('limit'),
      DISCUSSION_LIMITS.DEFAULT_PAGE_SIZE,
      DISCUSSION_LIMITS.MAX_PAGE_SIZE
    );

    const query: Record<string, unknown> = {};

    if (userRole !== 'admin') {
      const allowed = getAllowedDiscussionCategories(userRole);
      if (requestedCategory && requestedCategory !== 'All') {
        if (allowed.includes(requestedCategory)) {
          query.category = requestedCategory;
        } else {
          return NextResponse.json(
            { error: 'Forbidden: You do not have access to this category.' },
            { status: 403 }
          );
        }
      } else {
        query.category = { $in: allowed };
      }
    } else if (requestedCategory && requestedCategory !== 'All') {
      if (!isValidDiscussionCategory(requestedCategory)) {
        return NextResponse.json(
          { error: 'Invalid discussion category filter.' },
          { status: 400 }
        );
      }
      query.category = requestedCategory;
    }

    if (searchQuery) {
      const escaped = escapeRegex(searchQuery, DISCUSSION_LIMITS.MAX_SEARCH_QUERY_LENGTH);
      if (escaped) {
        const regex = new RegExp(escaped, 'i');
        query.$or = [{ title: { $regex: regex } }, { content: { $regex: regex } }];
      }
    }

    const [discussions, total] = await Promise.all([
      Discussion.find(query)
        .select('title content category authorId authorName authorRole upvotes downvotes isEdited editedAt createdAt updatedAt replies._id')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Discussion.countDocuments(query),
    ]);

    const viewer = buildDiscussionViewer(sessionUser, false);
    const mapped = discussions.map((doc) => serializeDiscussionSummary(doc, viewer));
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json({
      success: true,
      data: mapped,
      discussions: mapped,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error('Fetch Discussions Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to fetch discussions.' },
      { status: 500 }
    );
  }
}

// POST a new discussion
export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please log in to post a discussion.' },
        { status: 401 }
      );
    }

    const { role, id, email, name } = sessionUser;
    if (!role || role === 'user') {
      return NextResponse.json(
        { error: 'Forbidden: Complete profile registration before creating discussions.' },
        { status: 403 }
      );
    }

    if (!(await enforceDiscussionRateLimit('create', req, id))) {
      const rl = rateLimitExceededResponse('create', 'Rate limit exceeded. Please wait before creating another discussion.');
      return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers });
    }

    const parsedBody = await parseJsonBodyWithLimit(req, DISCUSSION_LIMITS.MAX_CREATE_BODY_BYTES);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
    }

    const validation = validateDiscussionCreatePayload(parsedBody.data);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    if (!isValidDiscussionCategory(validation.category)) {
      return NextResponse.json(
        { error: 'Invalid discussion category.' },
        { status: 400 }
      );
    }

    if (!canRoleAccessDiscussionCategory(role, validation.category)) {
      return NextResponse.json(
        { error: 'Forbidden: Your account role cannot post in this category.' },
        { status: 403 }
      );
    }

    await dbConnect();
    const suspension = await checkUserSuspension(id, email);
    if (suspension.suspended) {
      return NextResponse.json(
        {
          error: suspension.message || 'Your account is suspended from participating in discussions.',
          code: 'SUSPENDED',
        },
        { status: 403 }
      );
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const newDiscussion = await Discussion.create({
      title: validation.title,
      content: validation.content,
      category: validation.category,
      authorId: id,
      authorEmail: normalizedEmail,
      authorName: typeof name === 'string' && name.trim() ? name.trim() : 'Anonymous',
      authorRole: role,
      replies: [],
    });

    const viewer = buildDiscussionViewer(sessionUser, false);
    return NextResponse.json(serializeDiscussionDetail(newDiscussion, viewer), { status: 201 });
  } catch (error) {
    console.error('Create Discussion Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Failed to create discussion.' },
      { status: 500 }
    );
  }
}
