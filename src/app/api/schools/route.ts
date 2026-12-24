import { NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import School from '@/model/School';
import slugify from 'slugify';
import {
  escapeRegex,
  parsePagination,
  pickAllowedFields,
  requireAuth,
  upgradeUserRoleSafely,
} from '@/lib/security';
import { getViewerAccess, sanitizeSchoolRecord } from '@/lib/privacy';
import { isValidImageInput, normalizeImageUrl } from '@/lib/imageUtils';

const SCHOOL_CREATE_ALLOWED_FIELDS = [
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
  'email',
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
  'faqs',
  'terms_conditions',
  'privacy_policy',
  'anti_bullying_policy',
  'code_of_conduct',
  'mandatory_disclosure',
] as const;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');
    const city = searchParams.get('city');

    const query: Record<string, unknown> = {};

    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query.email = { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') };
    } else if (!viewer.isAdmin) {
      query.is_approved = { $ne: false };
    }

    if (city) {
      query.city = { $regex: new RegExp(`^${escapeRegex(city, 100)}$`, 'i') };
    }

    const { page, limit, skip } = parsePagination(searchParams);

    const [schools, total] = await Promise.all([
      School.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      School.countDocuments(query),
    ]);

    return NextResponse.json({
      schools: schools.map((s) => sanitizeSchoolRecord(s, viewer)),
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch schools' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await requireAuth({ checkSuspension: true });
    if (error) return error;
    await dbConnect();

    const body = await req.json();

    if (!body.name || !body.email || !body.phone_primary) {
      return NextResponse.json(
        { error: 'Name, email, and phone are required' },
        { status: 400 }
      );
    }

    const safeData = pickAllowedFields<Record<string, unknown>>(
      body,
      SCHOOL_CREATE_ALLOWED_FIELDS
    );

    if (safeData.logo_url !== undefined && !isValidImageInput(safeData.logo_url)) {
      return NextResponse.json({ error: 'Invalid logo_url format' }, { status: 400 });
    }
    if (safeData.cover_image_url !== undefined && !isValidImageInput(safeData.cover_image_url)) {
      return NextResponse.json({ error: 'Invalid cover_image_url format' }, { status: 400 });
    }
    if (safeData.logo_url) safeData.logo_url = normalizeImageUrl(safeData.logo_url) || '';
    if (safeData.cover_image_url) safeData.cover_image_url = normalizeImageUrl(safeData.cover_image_url) || '';

    safeData.slug =
      slugify(String(safeData.name), { lower: true, strict: true }) + '-' + Date.now();
    safeData.owner_user_id = user.id;
    safeData.is_verified = false;
    safeData.is_approved = true;

    const newSchool = await School.create(safeData);

    await upgradeUserRoleSafely(user.id, 'school');

    return NextResponse.json(newSchool, { status: 201 });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate entry (Email or Slug already exists)' },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: 'Failed to create school' }, { status: 500 });
  }
}
