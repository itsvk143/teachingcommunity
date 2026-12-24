import { NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import School from '@/model/School';
import slugify from 'slugify';
import { isOwnerOrAdmin, pickAllowedFields, requireAuth } from '@/lib/security';
import { getViewerAccess, isRecordOwner, sanitizeSchoolRecord } from '@/lib/privacy';
import { isValidImageInput, normalizeImageUrl } from '@/lib/imageUtils';

const SCHOOL_ALLOWED_FIELDS = [
  'name',
  'tagline',
  'school_type',
  'board',
  'medium',
  'school_code',
  'founded_year',
  'registration_number',
  'category',
  'gender_type',
  'phone_primary',
  'phone_secondary',
  'whatsapp',
  'website_url',
  'social_links',
  'address_line1',
  'city',
  'district',
  'country',
  'state',
  'pincode',
  'landmark',
  'area_type',
  'google_maps_url',
  'latitude',
  'longitude',
  'description_short',
  'description_long',
  'principal_message',
  'vision',
  'mission',
  'core_values',
  'why_choose_us',
  'principal_name',
  'principal_qualification',
  'principal_photo_url',
  'director_name',
  'contact_person_name',
  'contact_person_role',
  'office_timing',
  'total_teaching_staff',
  'total_non_teaching_staff',
  'class_range',
  'streams_offered',
  'subjects_offered',
  'academic_session',
  'student_count',
  'student_teacher_ratio',
  'examination_pattern',
  'special_programs',
  'special_education_support',
  'admission_open',
  'admission_start_date',
  'admission_end_date',
  'eligibility_criteria',
  'required_documents',
  'admission_process',
  'online_form_link',
  'admission_fee',
  'monthly_fee',
  'annual_charges',
  'transport_fee',
  'scholarships',
  'refund_policy_text',
  'campus_area',
  'classroom_count',
  'smart_classes',
  'library',
  'science_labs',
  'computer_lab',
  'playground',
  'indoor_games',
  'cctv',
  'drinking_water',
  'washrooms',
  'medical_room',
  'accessibility_ramp',
  'auditorium',
  'hostel_facility',
  'transport_facility',
  'bus_count',
  'sports_offered',
  'activities',
  'clubs',
  'annual_events',
  'security_guard',
  'fire_safety',
  'first_aid',
  'female_staff',
  'student_pickup_policy',
  'visitor_entry_policy',
  'bus_attendant',
  'academic_achievements',
  'board_results',
  'sports_achievements',
  'awards',
  'toppers_list',
  'alumni_achievements',
  'logo_url',
  'cover_image_url',
  'gallery_images',
  'video_gallery',
  'brochure_pdf_url',
  'prospectus_link',
  'google_rating',
  'parent_reviews',
  'testimonials',
  'media_mentions',
  'faqs',
  'terms_conditions',
  'privacy_policy',
  'anti_bullying_policy',
  'code_of_conduct',
  'mandatory_disclosure',
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid school ID' }, { status: 400 });
    }

    await dbConnect();
    const viewer = await getViewerAccess();
    const school = await School.findById(id).lean() as Record<string, unknown> | null;

    if (!school) {
      return NextResponse.json({ error: 'School not found' }, { status: 404 });
    }

    if (
      school.is_approved === false &&
      !viewer.isAdmin &&
      !isRecordOwner(viewer, school.email, school.owner_user_id)
    ) {
      return NextResponse.json({ error: 'School not found' }, { status: 404 });
    }

    return NextResponse.json(sanitizeSchoolRecord(school, viewer));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch school' }, { status: 500 });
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
      return NextResponse.json({ error: 'Invalid school ID' }, { status: 400 });
    }

    await dbConnect();
    const school = await School.findById(id);

    if (!school) {
      return NextResponse.json({ error: 'School not found' }, { status: 404 });
    }

    if (
      !isOwnerOrAdmin(user, {
        ownerId: school.owner_user_id,
        ownerEmail: school.email,
      })
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const isAdmin = user.role === 'admin';
    const allowedFields = isAdmin
      ? [...SCHOOL_ALLOWED_FIELDS, 'is_verified', 'is_approved', 'email']
      : SCHOOL_ALLOWED_FIELDS;

    const safeUpdate = pickAllowedFields<Record<string, unknown>>(body, allowedFields);

    if (safeUpdate.logo_url !== undefined && !isValidImageInput(safeUpdate.logo_url)) {
      return NextResponse.json({ error: 'Invalid logo_url format' }, { status: 400 });
    }
    if (safeUpdate.cover_image_url !== undefined && !isValidImageInput(safeUpdate.cover_image_url)) {
      return NextResponse.json({ error: 'Invalid cover_image_url format' }, { status: 400 });
    }
    if (safeUpdate.logo_url) safeUpdate.logo_url = normalizeImageUrl(safeUpdate.logo_url) || '';
    if (safeUpdate.cover_image_url) safeUpdate.cover_image_url = normalizeImageUrl(safeUpdate.cover_image_url) || '';

    if (typeof safeUpdate.name === 'string' && safeUpdate.name && safeUpdate.name !== school.name) {
      safeUpdate.slug = slugify(safeUpdate.name, { lower: true, strict: true }) + '-' + Date.now();
    }

    const updatedSchool = await School.findByIdAndUpdate(
      id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    return NextResponse.json(updatedSchool);
  } catch {
    return NextResponse.json({ error: 'Failed to update school' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = await requireAuth();
    if (error) return error;

    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid school ID' }, { status: 400 });
    }

    await dbConnect();
    const school = await School.findById(id);

    if (!school) {
      return NextResponse.json({ error: 'School not found' }, { status: 404 });
    }

    if (
      !isOwnerOrAdmin(user, {
        ownerId: school.owner_user_id,
        ownerEmail: school.email,
      })
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await school.deleteOne();

    return NextResponse.json({ message: 'School deleted successfully' });
  } catch {
    return NextResponse.json({ error: 'Failed to delete school' }, { status: 500 });
  }
}
