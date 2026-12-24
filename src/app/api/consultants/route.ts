import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import slugify from 'slugify';
import {
  escapeRegex,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
} from '@/lib/security';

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
    const { searchParams } = new URL(req.url);
    const ownerId = searchParams.get('ownerId');
    const email = searchParams.get('email');

    const criteria: Record<string, unknown>[] = [];
    if (email) {
      criteria.push({
        email: { $regex: new RegExp(`^${escapeRegex(email, 254)}$`, 'i') },
      });
    }
    if (ownerId && isValidObjectId(ownerId)) {
      criteria.push({ owner_user_id: ownerId });
    }

    const query = criteria.length > 0 ? { $or: criteria } : {};
    const consultants = await Consultant.find(query).sort({ createdAt: -1 });
    return NextResponse.json(consultants);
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
