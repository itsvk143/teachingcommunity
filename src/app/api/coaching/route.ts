import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import Coaching from '@/model/Coaching';
import slugify from 'slugify';
import {
  escapeRegex,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess, sanitizeCoachingRecord } from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';
import { buildCoachingDirectoryQuery } from '@/lib/directoryQueries';

const COACHING_CREATE_ALLOWED_FIELDS = [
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
  'email',
  'website_url',
  'contact_person_name',
  'enquiry_link',
  'contact_visibility',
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

    let query: Record<string, unknown>;
    if (criteria.length > 0) {
      query = { $or: criteria };
    } else {
      query = buildCoachingDirectoryQuery(searchParams, viewer.isAdmin).query;
    }

    const { page, limit, skip } = parsePagination(searchParams, 20, 200);
    const [coachings, total] = await Promise.all([
      Coaching.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Coaching.countDocuments(query),
    ]);

    const safeCoachings = coachings.map((c) => sanitizeCoachingRecord(c, viewer));
    const pages = Math.max(1, Math.ceil(total / limit));

    if (searchParams.get('paginated') === '1') {
      return NextResponse.json({
        coachings: safeCoachings,
        pagination: { total, page, limit, pages },
      });
    }

    return NextResponse.json(safeCoachings, {
      headers: {
        'X-Total-Count': String(total),
        'X-Page': String(page),
        'X-Total-Pages': String(pages),
        'X-Limit': String(limit),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch coachings' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    const body = await req.json();

    if (!body.name || !body.email || (!body.phone && !body.phone_primary)) {
      return NextResponse.json(
        { error: 'Name, email, and phone are required' },
        { status: 400 }
      );
    }

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      COACHING_CREATE_ALLOWED_FIELDS
    );

    const imageValidation = validateAndNormalizeImageFields(
      safeData,
      ['logo_url', 'cover_image_url'],
      ['gallery_images']
    );
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(safeData, ['website_url', 'enquiry_link']);
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

    if (!safeData.phone_primary && typeof body.phone === 'string') {
      safeData.phone_primary = body.phone;
    }

    const slug = `${slugify(String(safeData.name), { lower: true, strict: true })}-${Date.now()}`;
    safeData.slug = slug;
    safeData.owner_user_id = user.id;
    safeData.is_verified = false;
    safeData.is_approved = true;

    const newCoaching = await Coaching.create(safeData);

    await upgradeUserRoleSafely(user.id, 'coaching');

    return NextResponse.json(newCoaching, { status: 201 });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate entry: A record with this email, slug, or ID already exists.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: 'Failed to create coaching' }, { status: 500 });
  }
}
