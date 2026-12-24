import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import slugify from 'slugify';
import { isOwnerOrAdmin, pickAllowedFields, requireAuth } from '@/lib/security';
import { getViewerAccess, isRecordOwner, sanitizeCoachingRecord } from '@/lib/privacy';
import { isValidImageInput, normalizeImageUrl } from '@/lib/imageUtils';

const COACHING_ALLOWED_FIELDS = [
  'name',
  'brand_name',
  'center_name',
  'description_short',
  'description_long',
  'exam_types',
  'streams',
  'classes_supported',
  'courses_offered',
  'course_categories',
  'categories',
  'mode',
  'medium',
  'batch_timing',
  'address_line1',
  'address_line2',
  'landmark',
  'area_locality',
  'city',
  'district',
  'state',
  'pincode',
  'country',
  'latitude',
  'longitude',
  'google_maps_url',
  'phone_primary',
  'phone_secondary',
  'whatsapp_number',
  'website_url',
  'contact_person_name',
  'enquiry_link',
  'contact_visibility',
  'google_place_id',
  'google_rating',
  'google_review_count',
  'google_category',
  'google_business_status',
  'open_now',
  'working_hours',
  'popular_times',
  'google_listing_url',
  'logo_url',
  'cover_image_url',
  'gallery_images',
  'videos',
  'brochure_pdf_url',
  'fee_range_min',
  'fee_range_max',
  'course_fees',
  'currency',
  'pricing_note',
  'installment_available',
  'free_demo_available',
  'faculty_count',
  'top_faculties',
  'teaching_methodology',
  'doubt_support',
  'batch_strength_avg',
  'student_teacher_ratio',
  'student_count',
  'non_academic_staff_count',
  'subject_wise_faculty',
  'ac_classrooms',
  'smart_classes',
  'library',
  'wifi',
  'study_room',
  'hostel_support',
  'transport_available',
  'separate_doubt_counter',
  'cctv',
  'biometric_attendance',
  'parking',
  'top_results',
  'selection_count_neet',
  'selection_count_jee',
  'result_highlights_text',
  'success_stories',
  'review_tags',
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }

    await dbConnect();
    const viewer = await getViewerAccess();
    const coaching = await Coaching.findById(id).lean() as Record<string, unknown> | null;

    if (!coaching) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    if (
      coaching.is_approved === false &&
      !viewer.isAdmin &&
      !isRecordOwner(viewer, coaching.email, coaching.owner_user_id)
    ) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    return NextResponse.json(sanitizeCoachingRecord(coaching, viewer));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch coaching' }, { status: 500 });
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
      return NextResponse.json({ error: 'Invalid coaching ID' }, { status: 400 });
    }

    await dbConnect();
    const coaching = await Coaching.findById(id);

    if (!coaching) {
      return NextResponse.json({ error: 'Coaching not found' }, { status: 404 });
    }

    if (
      !isOwnerOrAdmin(user, {
        ownerId: coaching.owner_user_id,
        ownerEmail: coaching.email,
      })
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...COACHING_ALLOWED_FIELDS, 'is_verified', 'is_approved', 'email']
      : COACHING_ALLOWED_FIELDS;

    const safeUpdate = pickAllowedFields<Record<string, unknown>>(body, allowedFields);

    if (safeUpdate.logo_url !== undefined && !isValidImageInput(safeUpdate.logo_url)) {
      return NextResponse.json({ error: 'Invalid logo_url format' }, { status: 400 });
    }
    if (safeUpdate.cover_image_url !== undefined && !isValidImageInput(safeUpdate.cover_image_url)) {
      return NextResponse.json({ error: 'Invalid cover_image_url format' }, { status: 400 });
    }
    if (safeUpdate.logo_url) safeUpdate.logo_url = normalizeImageUrl(safeUpdate.logo_url) || '';
    if (safeUpdate.cover_image_url) safeUpdate.cover_image_url = normalizeImageUrl(safeUpdate.cover_image_url) || '';

    if (typeof safeUpdate.name === 'string' && safeUpdate.name && safeUpdate.name !== coaching.name) {
      safeUpdate.slug = slugify(safeUpdate.name, { lower: true, strict: true });
    }

    const updatedCoaching = await Coaching.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedCoaching);
  } catch {
    return NextResponse.json({ error: 'Failed to update coaching' }, { status: 500 });
  }
}
