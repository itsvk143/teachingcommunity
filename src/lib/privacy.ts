import Coaching from '@/model/Coaching';
import Consultant from '@/model/Consultant';
import School from '@/model/School';
import { normalizeImageUrl } from '@/lib/imageUtils';
import { checkUserSuspension, getSessionUser, type SessionUser } from '@/lib/security';

export interface ViewerAccess {
  user: SessionUser | null;
  isAuthenticated: boolean;
  isSuspended: boolean;
  isAdmin: boolean;
  isAuthorizedRecruiter: boolean;
  isAuthorizedEducator: boolean;
  emailNormalized: string;
}

const SENSITIVE_RATE_LIMIT_STORE = new Map<string, { count: number; resetAt: number }>();

function pruneRateLimitStore(now: number) {
  if (SENSITIVE_RATE_LIMIT_STORE.size < 250) return;
  for (const [k, v] of SENSITIVE_RATE_LIMIT_STORE.entries()) {
    if (now > v.resetAt) {
      SENSITIVE_RATE_LIMIT_STORE.delete(k);
    }
  }
}

export function checkEndpointRateLimitWithMeta(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  pruneRateLimitStore(now);
  const entry = SENSITIVE_RATE_LIMIT_STORE.get(key);
  if (!entry || now > entry.resetAt) {
    SENSITIVE_RATE_LIMIT_STORE.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }
  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.count),
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

export function checkEndpointRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): boolean {
  return checkEndpointRateLimitWithMeta(key, maxRequests, windowMs).allowed;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}

export async function getViewerAccess(sessionUserOverride?: SessionUser | null): Promise<ViewerAccess> {
  const user = sessionUserOverride !== undefined ? sessionUserOverride : await getSessionUser();
  if (!user || !user.id) {
    return {
      user: null,
      isAuthenticated: false,
      isSuspended: false,
      isAdmin: false,
      isAuthorizedRecruiter: false,
      isAuthorizedEducator: false,
      emailNormalized: '',
    };
  }

  const emailNormalized = (user.email || '').trim().toLowerCase();
  const suspension = await checkUserSuspension(user.id, user.email);
  if (suspension.suspended) {
    return {
      user,
      isAuthenticated: true,
      isSuspended: true,
      isAdmin: false,
      isAuthorizedRecruiter: false,
      isAuthorizedEducator: false,
      emailNormalized,
    };
  }

  const role = user.role || 'user';
  const isAdmin = role === 'admin';
  let isAuthorizedRecruiter = isAdmin || role === 'hr';

  // Coaching/School/Consultant roles require an approved, actually owned org record to view hr_only contacts
  if (!isAuthorizedRecruiter && ['coaching', 'school', 'consultant'].includes(role)) {
    const ownerClauses: Record<string, unknown>[] = [{ owner_user_id: user.id }];
    if (emailNormalized) {
      ownerClauses.push({ email: emailNormalized });
    }
    const approvalClause = { is_approved: { $ne: false } };

    if (role === 'coaching') {
      isAuthorizedRecruiter = Boolean(
        await Coaching.exists({ $and: [{ $or: ownerClauses }, approvalClause] })
      );
    } else if (role === 'school') {
      isAuthorizedRecruiter = Boolean(
        await School.exists({ $and: [{ $or: ownerClauses }, approvalClause] })
      );
    } else if (role === 'consultant') {
      isAuthorizedRecruiter = Boolean(
        await Consultant.exists({ $and: [{ $or: ownerClauses }, approvalClause] })
      );
    }
  }

  const isAuthorizedEducator =
    isAuthorizedRecruiter || role === 'teacher' || role === 'non-teacher';

  return {
    user,
    isAuthenticated: true,
    isSuspended: false,
    isAdmin,
    isAuthorizedRecruiter,
    isAuthorizedEducator,
    emailNormalized,
  };
}

function toPlainObject(doc: unknown): Record<string, unknown> {
  if (!doc || typeof doc !== 'object') return {};
  const maybeMongoose = doc as { toObject?: () => Record<string, unknown> };
  const raw = typeof maybeMongoose.toObject === 'function' ? maybeMongoose.toObject() : (doc as Record<string, unknown>);
  return JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
}

function maskDobValue(dobValue: unknown): string | null {
  if (!dobValue) return null;
  const parsed = new Date(String(dobValue));
  if (Number.isNaN(parsed.getTime())) return null;
  const day = parsed.getDate().toString().padStart(2, '0');
  const month = (parsed.getMonth() + 1).toString().padStart(2, '0');
  return `${day}/${month}/XXXX`;
}

export function isRecordOwner(viewer: ViewerAccess, email?: unknown, ownerId?: unknown): boolean {
  if (!viewer.isAuthenticated || viewer.isSuspended) return false;
  if (ownerId && viewer.user?.id && String(ownerId) === String(viewer.user.id)) {
    return true;
  }
  if (
    typeof email === 'string' &&
    email.trim() &&
    viewer.emailNormalized &&
    email.trim().toLowerCase() === viewer.emailNormalized
  ) {
    return true;
  }
  return false;
}

export function sanitizeTeacherListItem(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email);
  if (viewer.isAdmin || owner) {
    return sanitizeTeacherDetail(raw, viewer);
  }

  return {
    _id: raw._id,
    unique_id: raw.unique_id,
    slug: raw.slug,
    name: raw.name,
    designation: raw.designation,
    subject: raw.subject,
    categories: raw.categories,
    category: raw.category,
    experience: raw.experience,
    country: raw.country,
    city: raw.city,
    state: raw.state,
    exams: raw.exams,
    photoUrl: normalizeImageUrl(raw.photoUrl),
    currentInstitute: raw.currentInstitute || raw.currentlyWorkingIn,
    currentlyWorkingIn: raw.currentlyWorkingIn,
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    isVerified: Boolean(raw.isVerified),
    sequence: raw.sequence,
    contactVisibility: raw.contactVisibility || 'everyone',
  };
}

export function sanitizeTeacherDetail(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email);
  const canViewRestricted = owner || viewer.isAdmin || viewer.isAuthorizedRecruiter;
  const contactVisibility = raw.contactVisibility === 'hr_only' ? 'hr_only' : 'everyone';
  const dobVisibility =
    raw.dobVisibility === 'hr_only' || raw.dobVisibility === 'mask_year'
      ? raw.dobVisibility
      : 'everyone';

  const canViewContact = contactVisibility === 'everyone' || canViewRestricted;

  const result: Record<string, unknown> = {
    _id: raw._id,
    unique_id: raw.unique_id,
    slug: raw.slug,
    name: raw.name,
    designation: raw.designation,
    subject: raw.subject,
    categories: raw.categories,
    category: raw.category,
    education: raw.education,
    experience: raw.experience,
    country: raw.country,
    city: raw.city,
    state: raw.state,
    nativeState: raw.nativeState,
    preferedState: raw.preferedState,
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    exams: raw.exams,
    photoUrl: normalizeImageUrl(raw.photoUrl),
    about: raw.about,
    workHistory: Array.isArray(raw.workHistory) ? raw.workHistory : [],
    ...(Array.isArray(raw.boards) ? { boards: raw.boards } : {}),
    ...(Array.isArray(raw.classLevels) ? { classLevels: raw.classLevels } : {}),
    ...(Array.isArray(raw.skills) ? { skills: raw.skills } : {}),
    ...(Array.isArray(raw.certifications) ? { certifications: raw.certifications } : {}),
    ...(Array.isArray(raw.achievements) ? { achievements: raw.achievements } : {}),
    qualifications: raw.qualifications,
    maxQualification: raw.maxQualification,
    graduationQualification: raw.graduationQualification,
    maxQualificationCollege: raw.maxQualificationCollege,
    graduationCollege: raw.graduationCollege,
    educationalQualification: raw.educationalQualification,
    currentInstitute: raw.currentInstitute,
    currentlyWorkingIn: raw.currentlyWorkingIn,
    previousInstitutes: raw.previousInstitutes,
    teachingVideoLink: raw.teachingVideoLink,
    socialLinks: raw.socialLinks,
    isVerified: Boolean(raw.isVerified),
    sequence: raw.sequence,
    contactVisibility,
    dobVisibility,
    gender: raw.gender,
    canViewContact,
    canViewSalary: canViewRestricted,
    createdAt: raw.createdAt,
  };

  if (canViewContact) {
    result.email = raw.email;
    result.phone = raw.phone;
    result.whatsapp = raw.whatsapp;
    result.resumeLink = raw.resumeLink;
  }

  if (canViewRestricted) {
    result.ctc = raw.ctc;
    result.maritalStatus = raw.maritalStatus;
  }

  if (owner || viewer.isAdmin) {
    result.currentEmployeeCode = raw.currentEmployeeCode;
    result.previousEmployeeCodes = raw.previousEmployeeCodes;
    result.aboutDraft = raw.aboutDraft || '';
    result.summaryMode = raw.summaryMode || 'hybrid';
    result.summaryUpdatedAt = raw.summaryUpdatedAt;
    result.summarySourceFingerprint = raw.summarySourceFingerprint || '';
    result.isOwner = owner;
  }

  if (canViewRestricted || dobVisibility === 'everyone') {
    result.dob = raw.dob;
    result.age = raw.age;
  } else if (dobVisibility === 'mask_year') {
    result.dob = maskDobValue(raw.dob);
  }

  return result;
}

export function sanitizeNonTeacherListItem(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email);
  if (viewer.isAdmin || owner) {
    return sanitizeNonTeacherDetail(raw, viewer);
  }

  return {
    _id: raw._id,
    unique_id: raw.unique_id,
    slug: raw.slug,
    name: raw.name,
    jobRole: raw.jobRole,
    experience: raw.experience,
    city: raw.city,
    state: raw.state,
    country: raw.country,
    photoUrl: normalizeImageUrl(raw.photoUrl),
    currentInstitute: raw.currentInstitute,
    isVerified: Boolean(raw.isVerified),
    sequence: raw.sequence,
    contactVisibility: raw.contactVisibility || 'everyone',
  };
}

export function sanitizeNonTeacherDetail(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email);
  const canViewRestricted = owner || viewer.isAdmin || viewer.isAuthorizedRecruiter;
  const contactVisibility = raw.contactVisibility === 'hr_only' ? 'hr_only' : 'everyone';
  const dobVisibility =
    raw.dobVisibility === 'hr_only' || raw.dobVisibility === 'mask_year'
      ? raw.dobVisibility
      : 'everyone';

  const canViewContact = contactVisibility === 'everyone' || canViewRestricted;

  const result: Record<string, unknown> = {
    _id: raw._id,
    unique_id: raw.unique_id,
    slug: raw.slug,
    name: raw.name,
    gender: raw.gender,
    jobRole: raw.jobRole,
    education: raw.education,
    experience: raw.experience,
    country: raw.country,
    state: raw.state,
    nativeState: raw.nativeState,
    preferedState: raw.preferedState,
    city: raw.city,
    photoUrl: normalizeImageUrl(raw.photoUrl),
    maxQualification: raw.maxQualification,
    graduationQualification: raw.graduationQualification,
    maxQualificationCollege: raw.maxQualificationCollege,
    graduationCollege: raw.graduationCollege,
    currentInstitute: raw.currentInstitute,
    careerObjective: raw.careerObjective,
    educationalQualification: raw.educationalQualification,
    technicalSkills: raw.technicalSkills,
    workExperience: raw.workExperience,
    keySkills: raw.keySkills,
    certifications: raw.certifications,
    introVideoLink: raw.introVideoLink,
    socialLinks: raw.socialLinks,
    languages: raw.languages,
    isVerified: Boolean(raw.isVerified),
    sequence: raw.sequence,
    contactVisibility,
    dobVisibility,
    canViewContact,
    canViewSalary: canViewRestricted,
    createdAt: raw.createdAt,
  };

  if (canViewContact) {
    result.email = raw.email;
    result.phone = raw.phone;
    result.whatsapp = raw.whatsapp;
    result.resumeLink = raw.resumeLink;
  }

  if (canViewRestricted) {
    result.ctc = raw.ctc;
    result.maritalStatus = raw.maritalStatus;
    result.address = raw.address;
    result.nationality = raw.nationality;
  }

  if (owner || viewer.isAdmin) {
    result.currentEmployeeCode = raw.currentEmployeeCode;
    result.previousEmployeeCodes = raw.previousEmployeeCodes;
    result.aboutDraft = raw.aboutDraft || '';
    result.summaryMode = raw.summaryMode || 'hybrid';
    result.summaryUpdatedAt = raw.summaryUpdatedAt;
    result.summarySourceFingerprint = raw.summarySourceFingerprint || '';
    result.isOwner = owner;
  }

  if (canViewRestricted || dobVisibility === 'everyone') {
    result.dob = raw.dob;
    result.age = raw.age;
  } else if (dobVisibility === 'mask_year') {
    result.dob = maskDobValue(raw.dob);
  }

  return result;
}

function sanitizeReviewsList(reviews: unknown, viewer: ViewerAccess): unknown[] {
  if (!Array.isArray(reviews)) return [];
  return reviews.map((rev) => {
    const r = rev as Record<string, unknown>;
    const isAuthor = Boolean(viewer.user?.id && r.userId && String(r.userId) === String(viewer.user.id));
    const replyObj = r.reply as { text?: unknown } | undefined;
    const sanitizedReply =
      replyObj && typeof replyObj.text === 'string' && replyObj.text.trim()
        ? r.reply
        : undefined;
    return {
      _id: r._id,
      userName: r.userName,
      rating: r.rating,
      comment: r.comment,
      review_category: r.review_category,
      createdAt: r.createdAt,
      ...(sanitizedReply ? { reply: sanitizedReply } : {}),
      ...(isAuthor || viewer.isAdmin ? { userId: r.userId } : {}),
    };
  });
}

export function sanitizeCoachingRecord(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email, raw.owner_user_id);
  const canViewRestricted = owner || viewer.isAdmin || viewer.isAuthorizedRecruiter;
  const visibility = raw.contact_visibility === 'hr_only' ? 'hr_only' : 'everyone';
  const canViewContact = visibility === 'everyone' || canViewRestricted;

  const result: Record<string, unknown> = { ...raw };
  delete result.owner_user_id;
  delete result.logoUrl;

  result.logo_url = normalizeImageUrl(raw.logo_url || raw.logoUrl);
  result.cover_image_url = normalizeImageUrl(raw.cover_image_url);
  result.platform_reviews = sanitizeReviewsList(raw.platform_reviews, viewer);
  result.canViewContact = canViewContact;

  if (!canViewContact) {
    delete result.email;
    delete result.phone_primary;
    delete result.phone_secondary;
    delete result.phone;
    delete result.whatsapp_number;
    delete result.contact_person_name;
    delete result.ownerName;
  }

  if (owner || viewer.isAdmin) {
    result.owner_user_id = raw.owner_user_id;
  }

  return result;
}

export function sanitizeSchoolRecord(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email, raw.owner_user_id);
  const result: Record<string, unknown> = { ...raw };
  if (!owner && !viewer.isAdmin) {
    delete result.owner_user_id;
  }
  result.logo_url = normalizeImageUrl(raw.logo_url);
  result.cover_image_url = normalizeImageUrl(raw.cover_image_url);
  result.principal_photo_url = normalizeImageUrl(raw.principal_photo_url);
  result.platform_reviews = sanitizeReviewsList(raw.platform_reviews, viewer);
  return result;
}

export function sanitizeConsultantRecord(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.email, raw.owner_user_id);
  const result: Record<string, unknown> = { ...raw };
  if (!owner && !viewer.isAdmin) {
    delete result.owner_user_id;
  }
  result.logo_url = normalizeImageUrl(raw.logo_url);
  return result;
}

export function sanitizeHomeTuitionRecord(doc: unknown, viewer: ViewerAccess): Record<string, unknown> {
  const raw = toPlainObject(doc);
  const owner = isRecordOwner(viewer, raw.userEmail);
  const isStudentPost = raw.role === 'Student';

  const result: Record<string, unknown> = {
    _id: raw._id,
    name: raw.name,
    role: raw.role,
    location: raw.location,
    city: raw.city,
    country: raw.country,
    state: raw.state,
    subject: raw.subject,
    classGrade: raw.classGrade,
    budget: raw.budget,
    description: raw.description,
    mode: raw.mode,
    tuitionType: raw.tuitionType,
    tutorGenderPreference: raw.tutorGenderPreference,
    allowDirectContact: Boolean(raw.allowDirectContact),
    contactPreference: raw.contactPreference || 'in_app',
    createdAt: raw.createdAt,
  };

  if (owner || viewer.isAdmin) {
    result.userEmail = raw.userEmail;
    result.contact = raw.contact;
    result.studentGender = raw.studentGender;
    result.isApproved = raw.isApproved !== false;
    result.canViewContact = true;
    return result;
  }

  // Student personal contact info is NEVER exposed publicly or to third-party scrapers
  // Parent contact requires explicit consent (allowDirectContact) AND authenticated educator/recruiter viewer
  const canViewParentPhone =
    !isStudentPost &&
    Boolean(raw.allowDirectContact) &&
    raw.contactPreference !== 'in_app' &&
    viewer.isAuthenticated &&
    !viewer.isSuspended &&
    viewer.isAuthorizedEducator;

  if (canViewParentPhone) {
    result.contact = raw.contact;
    result.canViewContact = true;
  } else {
    result.canViewContact = false;
  }

  return result;
}
