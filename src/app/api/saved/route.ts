import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import SavedItem, { SAVED_ITEM_TYPES, type SavedItemType } from '@/model/SavedItem';
import Vacancy from '@/model/Vacancy';
import Teacher from '@/model/Teacher';
import NonTeacher from '@/model/NonTeacher';
import LibraryResource from '@/model/LibraryResource';
import { escapeRegex, parsePagination, requireAuth } from '@/lib/security';
import {
  getViewerAccess,
  sanitizeNonTeacherListItem,
  sanitizeTeacherListItem,
} from '@/lib/privacy';
import { checkSharedRateLimitWithMeta, getRequestClientIp } from '@/lib/rateLimit';

const CANDIDATE_SHORTLIST_ROLES = new Set([
  'coaching',
  'school',
  'consultant',
  'admin',
  'hr',
]);

function isValidItemType(val: unknown): val is SavedItemType {
  return typeof val === 'string' && (SAVED_ITEM_TYPES as readonly string[]).includes(val);
}

export async function GET(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    if (!isValidObjectId(user.id)) {
      return NextResponse.json({ items: [], ids: [], pagination: { total: 0, page: 1, pages: 1, limit: 50 } });
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const rawType = searchParams.get('itemType');
    const folderName = (searchParams.get('folderName') || '').trim();
    const idsOnly = searchParams.get('idsOnly') === '1';

    const query: Record<string, unknown> = { userId: user.id };
    if (rawType && isValidItemType(rawType)) {
      query.itemType = rawType;
    }
    if (folderName) {
      query.folderName = { $regex: new RegExp(`^${escapeRegex(folderName, 80)}$`, 'i') };
    }

    const { page, limit, skip } = parsePagination(searchParams, 50, 100);

    if (idsOnly) {
      const savedDocs = (await SavedItem.find(query)
        .select('itemType itemId folderName')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()) as unknown as Array<{ itemType: string; itemId: unknown; folderName?: string }>;
      return NextResponse.json({
        ids: savedDocs.map((d) => String(d.itemId)),
        items: savedDocs.map((d) => ({
          itemType: d.itemType,
          itemId: String(d.itemId),
          folderName: d.folderName || 'General',
        })),
      });
    }

    const [savedRaw, total] = await Promise.all([
      SavedItem.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SavedItem.countDocuments(query),
    ]);

    const savedDocs = savedRaw as unknown as Array<{
      _id: unknown;
      itemType: SavedItemType;
      itemId: unknown;
      candidateKind?: string;
      folderName?: string;
      notes?: string;
      createdAt?: Date;
    }>;

    const vacancyIds = savedDocs
      .filter((d) => d.itemType === 'vacancy')
      .map((d) => d.itemId);
    const candidateIds = savedDocs
      .filter((d) => d.itemType === 'candidate')
      .map((d) => d.itemId);
    const resourceIds = savedDocs
      .filter((d) => d.itemType === 'resource')
      .map((d) => d.itemId);

    const [vacancies, teachers, nonTeachers, resources, viewer] = await Promise.all([
      vacancyIds.length > 0
        ? Vacancy.find({ _id: { $in: vacancyIds }, isApproved: { $ne: false } })
            .select('jobTitle companyName location city state jobType salary salaryMin salaryMax vacancyCategory')
            .lean()
        : Promise.resolve([]),
      candidateIds.length > 0
        ? Teacher.find({ _id: { $in: candidateIds } }).lean()
        : Promise.resolve([]),
      candidateIds.length > 0
        ? NonTeacher.find({ _id: { $in: candidateIds } }).lean()
        : Promise.resolve([]),
      resourceIds.length > 0
        ? LibraryResource.find({ _id: { $in: resourceIds }, isApproved: { $ne: false } })
            .select('title subject exam classLevel resourceType url')
            .lean()
        : Promise.resolve([]),
      getViewerAccess(user),
    ]);

    const vacancyMap = new Map(
      (vacancies as Array<Record<string, unknown>>).map((v) => [String(v._id), v])
    );
    const teacherMap = new Map(
      (teachers as Array<Record<string, unknown>>).map((t) => [
        String(t._id),
        sanitizeTeacherListItem(t, viewer),
      ])
    );
    const nonTeacherMap = new Map(
      (nonTeachers as Array<Record<string, unknown>>).map((nt) => [
        String(nt._id),
        sanitizeNonTeacherListItem(nt, viewer),
      ])
    );
    const resourceMap = new Map(
      (resources as Array<Record<string, unknown>>).map((r) => [String(r._id), r])
    );

    const hydrated = savedDocs.map((doc) => {
      const idStr = String(doc.itemId);
      let target: Record<string, unknown> | null = null;
      if (doc.itemType === 'vacancy') {
        target = vacancyMap.get(idStr) || null;
      } else if (doc.itemType === 'candidate') {
        target = teacherMap.get(idStr) || nonTeacherMap.get(idStr) || null;
      } else if (doc.itemType === 'resource') {
        target = resourceMap.get(idStr) || null;
      }
      return {
        _id: String(doc._id),
        itemType: doc.itemType,
        itemId: idStr,
        candidateKind: doc.candidateKind || '',
        folderName: doc.folderName || 'General',
        notes: doc.notes || '',
        createdAt: doc.createdAt,
        item: target,
      };
    });

    return NextResponse.json({
      items: hydrated,
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('GET /api/saved error:', err);
    return NextResponse.json({ error: 'Failed to load saved items' }, { status: 500 });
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
      `saved-item:${user.id}:${clientIp}`,
      120,
      15 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many bookmark requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { itemType, itemId, candidateKind, folderName, notes } = body || {};

    if (!isValidItemType(itemType)) {
      return NextResponse.json({ error: 'Invalid itemType' }, { status: 400 });
    }

    if (!itemId || !isValidObjectId(itemId)) {
      return NextResponse.json({ error: 'Valid itemId is required' }, { status: 400 });
    }

    if (
      itemType === 'candidate' &&
      (!user.role || !CANDIDATE_SHORTLIST_ROLES.has(user.role))
    ) {
      return NextResponse.json(
        { error: 'Only registered recruiters, institutes, or admins can shortlist candidates' },
        { status: 403 }
      );
    }

    await dbConnect();

    let resolvedCandidateKind = '';
    if (itemType === 'vacancy') {
      const exists = await Vacancy.exists({ _id: itemId, isApproved: { $ne: false } });
      if (!exists) {
        return NextResponse.json({ error: 'Vacancy not found' }, { status: 404 });
      }
    } else if (itemType === 'candidate') {
      if (candidateKind === 'non-teacher') {
        const exists = await NonTeacher.exists({ _id: itemId });
        if (!exists) {
          return NextResponse.json({ error: 'Candidate not found' }, { status: 404 });
        }
        resolvedCandidateKind = 'non-teacher';
      } else {
        const isTeacher = await Teacher.exists({ _id: itemId });
        if (isTeacher) {
          resolvedCandidateKind = 'teacher';
        } else {
          const isNonTeacher = await NonTeacher.exists({ _id: itemId });
          if (!isNonTeacher) {
            return NextResponse.json({ error: 'Candidate not found' }, { status: 404 });
          }
          resolvedCandidateKind = 'non-teacher';
        }
      }
    } else if (itemType === 'resource') {
      const exists = await LibraryResource.exists({ _id: itemId, isApproved: { $ne: false } });
      if (!exists) {
        return NextResponse.json({ error: 'Library resource not found' }, { status: 404 });
      }
    }

    const cleanFolder =
      typeof folderName === 'string' && folderName.trim()
        ? folderName.trim().slice(0, 80)
        : 'General';
    const cleanNotes =
      typeof notes === 'string' ? notes.trim().slice(0, 500) : '';

    const existing = await SavedItem.findOne({
      userId: user.id,
      itemType,
      itemId,
    }).lean();

    if (existing) {
      return NextResponse.json(
        { savedItem: existing, alreadySaved: true },
        { status: 200 }
      );
    }

    const created = await SavedItem.create({
      userId: user.id,
      itemType,
      itemId,
      candidateKind: resolvedCandidateKind,
      folderName: cleanFolder,
      notes: cleanNotes,
    });

    return NextResponse.json(
      { savedItem: created, alreadySaved: false },
      { status: 201 }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json({ alreadySaved: true }, { status: 200 });
    }
    console.error('POST /api/saved error:', err);
    return NextResponse.json({ error: 'Failed to save item' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    if (!isValidObjectId(user.id)) {
      return NextResponse.json({ error: 'Invalid user account' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const savedId = searchParams.get('id');
    const itemType = searchParams.get('itemType');
    const itemId = searchParams.get('itemId');

    await dbConnect();

    if (savedId) {
      if (!isValidObjectId(savedId)) {
        return NextResponse.json({ error: 'Invalid saved item ID' }, { status: 400 });
      }
      const deleted = await SavedItem.findOneAndDelete({
        _id: savedId,
        userId: user.id,
      });
      if (!deleted) {
        return NextResponse.json({ error: 'Saved item not found' }, { status: 404 });
      }
      return NextResponse.json({ deleted: true, id: savedId });
    }

    if (!isValidItemType(itemType) || !itemId || !isValidObjectId(itemId)) {
      return NextResponse.json(
        { error: 'Provide either id or valid itemType and itemId' },
        { status: 400 }
      );
    }

    const deleted = await SavedItem.findOneAndDelete({
      userId: user.id,
      itemType,
      itemId,
    });
    if (!deleted) {
      return NextResponse.json({ error: 'Saved item not found' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, itemType, itemId });
  } catch (err) {
    console.error('DELETE /api/saved error:', err);
    return NextResponse.json({ error: 'Failed to remove saved item' }, { status: 500 });
  }
}
