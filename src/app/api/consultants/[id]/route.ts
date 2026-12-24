import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import { isOwnerOrAdmin, pickAllowedFields, requireAuth } from '@/lib/security';

const CONSULTANT_ALLOWED_FIELDS = [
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
  'website_url',
  'logo_url',
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: 'Invalid Consultant ID format' },
        { status: 400 }
      );
    }

    await dbConnect();

    const consultant = await Consultant.findById(id);

    if (!consultant) {
      return NextResponse.json(
        { error: 'Consultant not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(consultant);
  } catch (err) {
    console.error('Error fetching consultant:', err);
    return NextResponse.json(
      { error: 'Failed to fetch consultant' },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid Consultant ID' }, { status: 400 });
    }

    await dbConnect();
    const existingConsultant = await Consultant.findById(id);
    if (!existingConsultant) {
      return NextResponse.json({ error: 'Consultant not found' }, { status: 404 });
    }

    if (
      !isOwnerOrAdmin(user, {
        ownerId: existingConsultant.owner_user_id,
        ownerEmail: existingConsultant.email,
      })
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...CONSULTANT_ALLOWED_FIELDS, 'is_approved', 'email']
      : CONSULTANT_ALLOWED_FIELDS;

    const safeUpdate = pickAllowedFields<Record<string, unknown>>(body, allowedFields);

    const updatedConsultant = await Consultant.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedConsultant);
  } catch (err) {
    console.error('Error updating consultant:', err);
    return NextResponse.json(
      { error: 'Failed to update consultant' },
      { status: 500 }
    );
  }
}
