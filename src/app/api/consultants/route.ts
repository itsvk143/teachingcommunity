import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import slugify from 'slugify';
import {
  escapeRegex,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess, sanitizeConsultantRecord } from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';

const CONSULTANT_CREATE_ALLOWED_FIELDS = [
  'name',
  'brand_name',
  'description',
  'consultation_fee',
  'address_line1',
  'address_line2',
  'city',
  'country',
  'state',
  'pincode',
  'phone',
  'email',
  'website_url',
  'logo_url',
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const { searchParams } = new URL(req.url);
    const ownerId = searchParams.get('ownerId');
    const email = searchParams.get('email');

    const criteria: Record<string, unknown>[] = [];
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      criteria.push({
        email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') },
      });
    }
    if (ownerId && isValidObjectId(ownerId)) {
      if (!viewer.isAdmin && (!viewer.user?.id || String(viewer.user.id) !== String(ownerId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      criteria.push({ owner_user_id: ownerId });
    }

    const query: Record<string, unknown> =
      criteria.length > 0
        ? { $or: criteria }
        : viewer.isAdmin
          ? {}
          : { is_approved: { $ne: false } };

    const { page, limit, skip } = parsePagination(searchParams, 100, 200);
    const [consultants, total] = await Promise.all([
      Consultant.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Consultant.countDocuments(query),
    ]);

    const safeConsultants = consultants.map((c) => sanitizeConsultantRecord(c, viewer));
    const pages = Math.max(1, Math.ceil(total / limit));

    if (searchParams.get('paginated') === '1') {
      return NextResponse.json({
        consultants: safeConsultants,
        pagination: { total, page, limit, pages },
      });
    }

    return NextResponse.json(safeConsultants, {
      headers: {
        'X-Total-Count': String(total),
        'X-Page': String(page),
        'X-Total-Pages': String(pages),
        'X-Limit': String(limit),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch consultants' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    const body = await req.json();

    if (!body.name || !body.email || !body.phone) {
      return NextResponse.json(
        { error: 'Name, email, and phone are required' },
        { status: 400 }
      );
    }

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      CONSULTANT_CREATE_ALLOWED_FIELDS
    );

    const imageValidation = validateAndNormalizeImageFields(safeData, ['logo_url']);
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(safeData, ['website_url']);
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    const slugSource = String(safeData.brand_name || safeData.name || 'consultant');
    safeData.slug = `${slugify(slugSource, { lower: true, strict: true })}-${Date.now()}`;
    safeData.owner_user_id = user.id;
    safeData.is_approved = true;

    const newConsultant = await Consultant.create(safeData);

    await upgradeUserRoleSafely(user.id, 'consultant');

    return NextResponse.json(newConsultant, { status: 201 });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate entry: A record with this email, slug, or ID already exists.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: 'Failed to create consultant' }, { status: 500 });
  }
}
