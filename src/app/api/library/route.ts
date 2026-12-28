import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import LibraryResource, { LIBRARY_RESOURCE_TYPES } from '@/model/LibraryResource';
import {
  escapeRegex,
  getSessionUser,
  parsePagination,
  requireAuth,
} from '@/lib/security';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';
import {
  serializeLibraryResource,
  validateLibraryResourceUrl,
} from '@/lib/libraryUtils';

export async function GET(req: Request) {
  try {
    await dbConnect();
    const sessionUser = await getSessionUser();
    const isAdmin = sessionUser?.role === 'admin';

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const subject = (searchParams.get('subject') || '').trim();
    const exam = (searchParams.get('exam') || '').trim();
    const classLevel = (searchParams.get('classLevel') || '').trim();
    const resourceType = (searchParams.get('resourceType') || '').trim();
    const includeUnapproved = isAdmin && searchParams.get('includeUnapproved') === '1';

    const clauses: Record<string, unknown>[] = [];
    if (!includeUnapproved) {
      clauses.push({ isApproved: { $ne: false } });
    }
    if (search) {
      const searchRe = new RegExp(escapeRegex(search, 100), 'i');
      clauses.push({
        $or: [
          { title: searchRe },
          { description: searchRe },
          { subject: searchRe },
          { exam: searchRe },
        ],
      });
    }
    if (subject) {
      clauses.push({ subject: new RegExp(escapeRegex(subject, 100), 'i') });
    }
    if (exam) {
      clauses.push({ exam: new RegExp(escapeRegex(exam, 100), 'i') });
    }
    if (classLevel) {
      clauses.push({ classLevel: new RegExp(escapeRegex(classLevel, 80), 'i') });
    }
    if (
      resourceType &&
      (LIBRARY_RESOURCE_TYPES as readonly string[]).includes(resourceType)
    ) {
      clauses.push({ resourceType });
    }

    const query =
      clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };

    const { page, limit, skip } = parsePagination(searchParams, 12, 50);

    const [docs, total] = await Promise.all([
      LibraryResource.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LibraryResource.countDocuments(query),
    ]);

    const viewerId = sessionUser?.id ? String(sessionUser.id) : undefined;
    return NextResponse.json({
      resources: (docs as Array<Record<string, unknown>>).map((d) =>
        serializeLibraryResource(d, viewerId)
      ),
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('GET /api/library error:', err);
    return NextResponse.json(
      { error: 'Failed to load library resources' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    if (!isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Invalid user account' }, { status: 400 });
    }

    const clientIp = getRequestClientIp(req);
    const rate = await checkSharedRateLimitWithMeta(
      `library-submit:${user.id}:${clientIp}`,
      20,
      60 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many resource submissions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 180) : '';
    const description =
      typeof body?.description === 'string' ? body.description.trim().slice(0, 1500) : '';
    const subject =
      typeof body?.subject === 'string' ? body.subject.trim().slice(0, 100) : '';
    const exam = typeof body?.exam === 'string' ? body.exam.trim().slice(0, 100) : '';
    const classLevel =
      typeof body?.classLevel === 'string' ? body.classLevel.trim().slice(0, 80) : '';
    const resourceType =
      typeof body?.resourceType === 'string' &&
      (LIBRARY_RESOURCE_TYPES as readonly string[]).includes(body.resourceType)
        ? body.resourceType
        : 'PDF Notes';

    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: 'Title must be at least 3 characters' },
        { status: 400 }
      );
    }

    const normalizedUrl = validateLibraryResourceUrl(body?.url);
    if (!normalizedUrl) {
      return NextResponse.json(
        { error: 'A valid HTTPS resource URL is required (base64/data URIs and HTTP URLs are rejected)' },
        { status: 400 }
      );
    }

    await dbConnect();

    const created = await LibraryResource.create({
      title,
      description,
      subject,
      exam,
      classLevel,
      resourceType,
      url: normalizedUrl,
      isApproved: true,
      submittedBy: user.id,
      submittedByName:
        typeof user.name === 'string' && user.name.trim()
          ? user.name.trim().slice(0, 120)
          : 'Educator',
      upvotes: [],
      upvoteCount: 0,
    });

    return NextResponse.json(
      {
        resource: serializeLibraryResource(
          created.toObject() as unknown as Record<string, unknown>,
          user.id
        ),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/library error:', err);
    return NextResponse.json(
      { error: 'Failed to submit library resource' },
      { status: 500 }
    );
  }
}
