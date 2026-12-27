# STAGE 2: RECRUITMENT ENGINE — API SPECIFICATION (R0)

**Baseline Commit:** `75b6cf2` | **Compatibility:** All existing Stage 1 endpoints remain intact and backward compatible.

---

## 1. Cross-Cutting Security & Authorization Contract

Every Stage 2 API route enforces:
1. **Authentication:** `requireAuth({ checkSuspension: true })` (HTTP `401` unauthenticated, `403` suspended).
2. **Identity Integrity:** Never trust client-supplied `userId`, `role`, `ownerId`, `isApproved`, or `isVerified`. Derive actor from verified NextAuth JWT + DB suspension check.
3. **Organization Isolation:** `requireOrgRole(organizationId, minRoles[])` verifies an `ACTIVE` `OrganizationMember` record (or legacy `owner_user_id` + `is_approved !== false`, or `admin`). A recruiter from Org A receives HTTP `403` on any Org B vacancy/applicant/resume/note/interview.
4. **Input & ID Validation:** `isValidObjectId()`, `pickAllowedFields()`, explicit enum & length bounds, `escapeRegex()`, HTTP `400` on malformed IDs or payloads.
5. **Privacy Sanitization:** Extend `src/lib/privacy.ts` so candidate search/public views strip private emails, phones, `ctc`, `currentEmployeeCode`, masked `dob`, hidden current employer, and private `resumeLink`/`CandidateResume` URLs unless authorized (`owner`, `admin`, verified org recruiter per consent, or active job application consent).

---

## 2. Candidate Profile & Resume Endpoints (R1)

| Method & Path | Access | Summary & Rules |
|---|---|---|
| `GET /api/candidate/profile` | Authenticated (`teacher` / `non-teacher` / `user`) | Returns current user's teacher & non-teacher profile(s), completeness breakdown (missing fields list), and privacy settings. |
| `PUT /api/candidate/profile` | Owner (checkSuspension) | Updates structured headline, summary, subjects, classes, boards, qualifications, `workExperience[]`, `jobPreferences`, and `privacySettings` using allowlists. Recalculates `profileCompleteness`. |
| `GET /api/resumes` | Owner (`401`/`403`) | Lists candidate's uploaded `CandidateResume` versions (`isDeleted: false`) with metadata (fileName, size, version, isActive, visibility). |
| `POST /api/resumes` | Authenticated candidate (`checkSuspension`, rate limited) | Multipart upload: validates PDF magic bytes (`%PDF-`) + MIME + size limit (e.g. `<= 5 MB`), scans/rejects unsafe content, stores in controlled object storage, creates `CandidateResume`, optionally extracts text (`isParsedVerified: false`). |
| `GET /api/resumes/[id]/download` | Owner, Admin, or Authorized Employer (only if candidate consented via active job application or `resumeVisibility` allows verified recruiter) | Streams or redirects to short-lived signed download URL; logs `RecruitmentAuditLog` (`RESUME_DOWNLOAD`). Never exposes direct permanent storage URLs publicly. Returns `403` to unauthorized viewers. |
| `PATCH /api/resumes/[id]` | Owner only | Sets active resume or updates metadata/visibility. |
| `DELETE /api/resumes/[id]` | Owner only | Soft-deletes resume (`isDeleted: true`, retention-aware if attached to active application). |

*(Existing `/api/teachers`, `/api/teachers/[id]`, `/api/non-teachers`, `/api/non-teachers/[id]` remain active, adding duplicate pre-check to `POST /api/non-teachers` returning `409`.)*

---

## 3. Organization & Recruiter Team Endpoints (R2)

| Method & Path | Access | Summary & Rules |
|---|---|---|
| `GET /api/organizations/mine` | Authenticated employer/member | Returns organizations where user is `ACTIVE` `OrganizationMember` (or legacy owner) plus their org role & permissions. |
| `GET /api/organizations/[id]/members` | Org `OWNER` / `ADMIN` / `HR_MANAGER` / `admin` | Lists organization members (`ACTIVE`, `INVITED`, `REVOKED`). |
| `POST /api/organizations/[id]/members` | Org `OWNER` / `ADMIN` | Invites/adds a user by email with role (`ADMIN`, `HR_MANAGER`, `RECRUITER`, `INTERVIEWER`, `VIEWER` — cannot assign `OWNER`). |
| `PATCH /api/organizations/[id]/members/[memberId]` | Org `OWNER` / `ADMIN` | Updates role or revokes membership (`status: 'REVOKED'`), taking effect immediately on subsequent requests. |
| `DELETE /api/organizations/[id]/members/[memberId]` | Org `OWNER` / `ADMIN` | Removes/revokes team access (cannot remove the sole `OWNER`). |

---

## 4. Job Management, Discovery & Application Endpoints (R2–R3)

| Method & Path | Access | Summary & Rules |
|---|---|---|
| `GET /api/vacancies` | Public / Optional Auth *(filters & pagination)* | Supports `page`, `limit`, `q`, `category` (`Teaching`/`Non-Teaching`), `subject`, `city`, `state`, `jobType`, `workMode`, `experience`, `salaryMin`, `board`, `exam`, `sort` (`latest`/`salary_desc`). Public callers receive only `isApproved: true` AND `status: 'PUBLISHED'` (plus legacy docs missing `status`). `postedBy`/`organizationId` returns drafts/paused/closed only to authorized org members or `admin`. |
| `POST /api/vacancies` | Authenticated Org Member (`OWNER`/`ADMIN`/`HR_MANAGER`) or `admin`/`hr` | Validates payload, sets `organizationId`, controlled initial `status` (`DRAFT` or `PUBLISHED` per policy / admin moderation setting), sends notification only to opted-in candidates when `PUBLISHED`. |
| `PUT /api/vacancies/[id]` | Org (`OWNER`/`ADMIN`/`HR_MANAGER`) or `postedBy` or `admin` | Allowlist update including valid `status` transitions (`DRAFT` -> `PUBLISHED` -> `PAUSED`/`CLOSED`/`ARCHIVED`). |
| `GET /api/saved-jobs` / `POST /api/saved-jobs` / `DELETE /api/saved-jobs/[vacancyId]` | Authenticated user (`checkSuspension`) | Bookmark/unbookmark vacancies (`SavedJob`). |
| `POST /api/applications` | Authenticated non-suspended candidate (`teacher`/`non-teacher` or verified profile) | Verifies `vacancy.isApproved === true` & `status === 'PUBLISHED'`, checks deadline, validates required `answers[]`, checks unique `{ vacancyId, userId }` (`409` duplicate), attaches active `resumeId` & records `consentSharedAt`, creates `status: 'APPLIED'` + initial `statusHistory` entry. |
| `PATCH /api/applications/[id]/withdraw` | Application owner only | Transitions `status` -> `WITHDRAWN` with timestamp + `statusHistory` (disallowed if already `HIRED` or `REJECTED`). |

---

## 5. Employer Dashboard, ATS, Candidate Search & Interviews (R4–R6)

| Method & Path | Access | Summary & Rules |
|---|---|---|
| `GET /api/employer/overview` | Org Member (`VIEWER`+) | Live MongoDB aggregations scoped to `organizationId`: active/expiring vacancies, total/new/under-review/shortlisted/interview-scheduled/offer-sent/hired counts, pipeline conversion rates, recent applicants. |
| `GET /api/vacancies/[id]/applicants` | Org Member (`RECRUITER`+ / assigned `INTERVIEWER`) or `admin` | Extended with `status`, `q`, `applicantType`, `page`, `limit` pagination; enforces applicant consent/org isolation; omits internal notes from non-org users. |
| `PATCH /api/applications/[id]/status` | Org Member (`HR_MANAGER`/`RECRUITER`/`OWNER`/`ADMIN`) or `admin` | Enforces valid state machine (`APPLIED` -> `UNDER_REVIEW`/`SHORTLISTED`/`REJECTED`, `SHORTLISTED` -> `INTERVIEW_SCHEDULED`/`REJECTED`, etc.), appends `{ previousStatus, newStatus, actorId, reason, changedAt }` to `statusHistory`, records `RecruitmentAuditLog`, emits notification. |
| `GET/POST /api/applications/[id]/notes` | Org Member (`RECRUITER`+ / `INTERVIEWER`) | CRUD for internal `RecruitmentNote` scoped strictly to `application.organizationId`. **Candidates always receive `403`.** |
| `GET /api/candidates/search` | Authenticated Verified Recruiter / Org Member (`hr_only` fields restricted) | Unified indexed search over `Teacher` & `NonTeacher` (+ optional resume text search): `candidateType`, `q`, `subjects[]`, `classes[]`, `boards[]`, `exams[]`, `designation`, `qualification`, `certifications[]`, `country`, `state`, `city`, `preferredLocation`, `relocation`, `experienceMin`, `experienceMax`, `expectedSalaryMax`, `availability`, `workMode`, `noticePeriodMax`, `sort`, `page`, `limit`. Returns explainable `matchReasons[]` when `vacancyId` is supplied. Never uses age/gender/religion/maritalStatus for matching or ranking. |
| `GET/POST/DELETE /api/employer/saved-candidates` | Org Member (`RECRUITER`+) | Save/tag/remove candidates isolated per `organizationId`. |
| `GET/POST/DELETE /api/employer/saved-searches` | Org Member (`RECRUITER`+) | Persist search filters & notification toggle per `organizationId`. |
| `GET/POST /api/interviews` & `PATCH /api/interviews/[id]` | Org (`HR_MANAGER`/`RECRUITER`/`INTERVIEWER`) or Candidate (RSVP `PATCH` only) | Schedule interview (date, time, timezone, `IN_PERSON`/`VIDEO`/`TELEPHONE`/`DEMO_CLASS`, venue/URL, interviewers), candidate confirmation/reschedule request, cancel, submit private interviewer feedback (hidden from candidate!). |
| `GET/PATCH /api/notifications` | Authenticated owner | Fetch paginated notifications and mark read / update notification preferences. |
| `GET/PATCH /api/admin/recruitment` | `admin` only | Organization verification review, vacancy moderation, abuse report handling, audit log viewer. |

---

## 6. Bug Fix Bundled cleanly in Stage 2 Scope
- Fix `src/app/api/messages/route.ts` `GET` handler (`receiverEmail: session.user.email.trim().toLowerCase()`) so normalized replies reach recipients reliably.
- Fix `POST /api/non-teachers` duplicate email check (`409` instead of `500` on unique violation).
