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
  validateExternalUrlFields,
} from '@/lib/security';
import { getViewerAccess, sanitizeSchoolRecord } from '@/lib/privacy';
import { validateAndNormalizeImageFields } from '@/lib/imageUtils';
import { buildSchoolDirectoryQuery } from '@/lib/directoryQueries';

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

    let query: Record<string, unknown> = {};

    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!viewer.isAdmin && (!viewer.emailNormalized || viewer.emailNormalized !== normalizedEmail)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query.email = { $regex: new RegExp(`^${escapeRegex(normalizedEmail, 254)}$`, 'i') };
    } else {
      query = buildSchoolDirectoryQuery(searchParams, viewer.isAdmin).query;
    }

    const { page, limit, skip } = parsePagination(searchParams, 9, 100);
    const schoolQuery = School.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit);

    if (!viewer.isAuthenticated && !email) {
      schoolQuery.select(
        '_id slug unique_id name tagline school_type board medium category school_code address_line1 city state logo_url contact_visibility is_approved createdAt'
      );
    }

    const [schools, total] = await Promise.all([
      schoolQuery.lean(),
      School.countDocuments(query),
    ]);

    return NextResponse.json({
      schools: schools.map((s) => sanitizeSchoolRecord(s, viewer)),
      pagination: {
        total,
        page,
        limit,
        pages: Math.max(1, Math.ceil(total / limit)),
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

    const imageValidation = validateAndNormalizeImageFields(
      safeData,
      ['logo_url', 'cover_image_url', 'principal_photo_url'],
      ['gallery_images']
    );
    if (!imageValidation.ok) {
      return NextResponse.json({ error: imageValidation.error }, { status: 400 });
    }

    const urlValidation = validateExternalUrlFields(safeData, ['website_url'], ['social_links']);
    if (!urlValidation.ok) {
      return NextResponse.json({ error: urlValidation.error }, { status: 400 });
    }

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
