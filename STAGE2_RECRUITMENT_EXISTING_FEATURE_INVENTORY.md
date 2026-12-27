# STAGE 2: RECRUITMENT ENGINE — EXISTING FEATURE INVENTORY (R0)

**Baseline Commit:** `75b6cf2` | **Audit Date:** 2026-12-24 | **Mode:** Read-Only

---

## 1. User Identity, Roles & Auth

| Component | File(s) | Existing Behavior | Classification |
|---|---|---|---|
| **User Model** | `src/model/User.js` | Fields: `name`, `email` (`unique, lowercase, trim`), `password`, `role` enum (`user`, `admin`, `hr`, `coaching`, `consultant`, `teacher`, `non-teacher`, `school`, `parent`, `student`), `isSuspended`, `suspensionEndDate`, `createdAt`. | **EXISTS — reuse** |
| **Auth Config** | `src/lib/auth.js` | NextAuth JWT (`NEXTAUTH_SECRET \|\| JWT_SECRET`), Credentials + Google OAuth, verified-email check, suspension enforcement on login & JWT refresh (returns `null` session when suspended). | **EXISTS — reuse** |
| **Role Upgrade** | `src/lib/security.ts` (`upgradeUserRoleSafely`), `src/app/api/user/sync-role/route.ts` | Upgrades `role === 'user'` atomically to one of `['teacher', 'non-teacher', 'coaching', 'consultant', 'school', 'parent', 'student']`; never downgrades `admin`/`hr` or existing roles. Sync priority order in `/api/user/sync-role`: Consultant > Coaching > School > Teacher > NonTeacher > Parent > Student. | **EXISTS — extend** |
| **Middleware** | `src/middleware.ts` | Protects `/admin/*` (admin only), `/dashboard/*`, `/inbox/*`, `/teachersadmin/*`, `/nonteachersadmin/*` (self-service `/new` and `/*/edit` open to logged-in users; management views admin-only). Needs matcher coverage for new Stage 2 `/employer/*` & `/candidate/*` routes. | **PARTIAL — extend** |
| **Security & Privacy Helpers** | `src/lib/security.ts`, `src/lib/privacy.ts` | `requireAuth`, `requireAdmin`, `isOwnerOrAdmin`, `checkUserSuspension`, `escapeRegex`, `pickAllowedFields`, `parsePagination`, `getViewerAccess`, `checkEndpointRateLimit`, `sanitizeTeacher*`, `sanitizeNonTeacher*`, `sanitizeCoachingRecord`, `sanitizeSchoolRecord`, `sanitizeConsultantRecord`, `sanitizeHomeTuitionRecord`. | **EXISTS — extend** |

---

## 2. Candidate Profiles (Teaching & Non-Teaching)

| Area | File(s) | Existing Fields & Capabilities | Classification |
|---|---|---|---|
| **Teacher Schema** | `src/model/Teacher.ts` | `name`, `email` (unique), `phone`, `whatsapp`, `contactVisibility` (`everyone`/`hr_only`), `categories[]`, `category`, `designation` (`LECTURER`, `HOD`, `BRANCH HEAD`, `CITY HEAD`, `STATE HEAD`, `CLUSTER HEAD`), `gender`, `maritalStatus`, `subject[]`, `education`, `experience`, `state`, `nativeState`, `preferedState[]`, `currentlyWorkingIn`, `city` (indexed), `exams[]` (indexed), `age`, `dob`, `dobVisibility` (`everyone`/`hr_only`/`mask_year`), `photoUrl`, `about`, `qualifications.{ug,pg,doctorate,professional[]}`, `maxQualification`, `graduationQualification`, `educationalQualification[]`, `currentInstitute`, `currentEmployeeCode`, `previousInstitutes`, `previousEmployeeCodes`, `ctc`, `resumeLink`, `teachingVideoLink`, `socialLinks`, `slug`, `isVerified`, `sequence` (indexed), `unique_id` (`T{n}`). | **PARTIAL — extend** |
| **Non-Teacher Schema** | `src/model/NonTeacher.ts` | All base fields above + `jobRole[]`, `country`, `address`, `nationality`, `religion`, `languages[]`, `careerObjective`, `technicalSkills[]`, `workExperience[]`, `keySkills[]`, `certifications[]`, `introVideoLink`, `unique_id` (`A{n}`). Note: missing `designation`, `preferredWorkLocation`, salary/mode preferences. | **PARTIAL — extend** |
| **Taxonomy & Config** | `src/utils/teachingCategories.js`, `src/utils/educationConfig.js`, `src/utils/indianCities.js`, `src/lib/indianCities.js`, `src/utils/coachingCategories.js` | Rich pre-built Indian school/foundation/JEE/NEET/commerce/arts/govt exam-subject taxonomy, degree/specialization map (`B.Ed`, `M.Ed`, `CTET`, `TET`, `NET`, `PhD`, etc.), and state-city mappings. Note duplicate city helpers (`src/lib/indianCities.js` vs `src/utils/indianCities.js`). | **EXISTS — reuse** |
| **Teacher APIs** | `src/app/api/teachers/route.ts`, `[id]/route.ts`, `lookup/route.js`, `reorder/route.ts` | `GET` (admin/owner email lookup OR paginated list sorted by `sequence`), `POST` (auth + suspension check + role upgrade), `[id]` (`GET`/`PUT`/`DELETE` with allowlist & owner/admin check), `lookup` (`ObjectId` or `unique_id` public card summary), `reorder` (admin sequence update). **Gap:** zero search/filter params in `GET /api/teachers`. | **PARTIAL — extend** |
| **Non-Teacher APIs** | `src/app/api/non-teachers/route.ts`, `[id]/route.ts` | Same pattern (`GET`, `POST`, `PUT`, `DELETE`). `POST` lacks explicit duplicate email pre-check (returns `500` on unique violation instead of `409`). Zero search/filter params in `GET`. | **DEFECTIVE / PARTIAL** |
| **Candidate Directory & Profile UI** | `/teacherspublic`, `/teacherspublic/[id]`, `/teachersadmin/*`, `/nonteacherspublic`, `/nonteacherspublic/[id]`, `/nonteachersadmin/*` | Server-sanitized SSR list (`limit(1000)`) + client-side filtering in `TeachersPublicClient.jsx` & `NonTeachersClient.jsx`; detail views (`TeacherProfileView.jsx`, `NonTeacherProfileView.jsx`) with masked DOB, contact reveal (`ContactReveal.jsx`), and messaging trigger. | **PARTIAL — extend** |

---

## 3. Organizations & Employers

| Area | File(s) | Existing Behavior | Classification |
|---|---|---|---|
| **Coaching Model & APIs** | `src/model/Coaching.ts`, `/api/coaching/**`, `/coaching/**` | Rich profile (courses, categories, facilities, results, faculty links, reviews, `owner_user_id`, `claim_status`, `is_approved`, `is_verified`, `contact_visibility`). Supports owner/admin `PUT`/`DELETE` with field allowlists. | **PARTIAL — extend** |
| **School Model & APIs** | `src/model/School.ts`, `/api/schools/**`, `/schools/**` | Comprehensive school profile (boards, classes, staffing counts, facilities, safety, reviews, `owner_user_id`, `is_approved`, `is_verified`). Missing `contact_visibility` parity. | **PARTIAL — extend** |
| **Consultant Model & APIs** | `src/model/Consultant.ts`, `/api/consultants/**`, `/consultants/**` | Brand, fee, location, contact, `owner_user_id`, `is_approved`. | **PARTIAL — extend** |
| **Employer Recruiter Isolation** | `src/lib/privacy.ts#L69-L97`, `src/app/api/vacancies/[id]/applicants/route.ts#L39-L65` | `getViewerAccess()` & applicant check verify that `coaching`/`school`/`consultant` user actually owns an approved organization record (`owner_user_id` or `email` + `is_approved !== false`). **Gap:** no multi-user organization teams (`OrganizationMember`). | **PARTIAL — extend** |

---

## 4. Jobs, Applications, Messaging & Dashboard

| Area | File(s) | Existing Behavior | Classification |
|---|---|---|---|
| **Vacancy Model & APIs** | `src/model/Vacancy.ts`, `/api/vacancies/route.ts`, `[id]/route.ts`, `admin/route.ts` | Supports job fields, `vacancyCategory` (`Teaching`/`Non-Teaching`), `requirements[]`, `selectionProcess`, `isApproved`, `postedBy`, `posterRole`. **Issues:** (1) `POST` hardcodes `isApproved = true`; (2) `GET /api/vacancies` lacks filter/search/pagination params; (3) `PUT`/`DELETE` check `postedBy === user.id` without team org check; (4) no lifecycle statuses beyond `isApproved`. | **PARTIAL — extend** |
| **Application Model & APIs** | `src/model/Application.ts`, `/api/applications/route.ts`, `/api/vacancies/[id]/applicants/route.ts` | Unique `{ vacancyId, userId }` index prevents duplicate applications; `GET /api/applications` returns candidate's populated applications; `GET /api/vacancies/[id]/applicants` hydrates `Teacher`/`NonTeacher` profiles by email. **Issues:** (1) `POST /api/applications` does not check `isSuspended`, user role, or `vacancy.isApproved`; (2) no ATS statuses, history, or withdrawal; (3) no resume snapshot or recruiter notes; (4) applicants API fetches raw `email`/`phone`/`resumeLink` directly. | **DEFECTIVE / PARTIAL** |
| **Employer Applicants UI** | `src/app/vacancies/[id]/applicants/page.jsx`, `src/app/admin/vacancies/[id]/applicants/page.jsx` | Employer page displays hydrated Teaching & Non-Teaching applicants with search + type filter + safe resume link check (`isSafeHttpUrl`). Lacks status transitions, notes, shortlisting, or interview actions. | **PARTIAL — extend** |
| **Dashboard** | `src/app/dashboard/page.js`, `src/app/admin/page.jsx` | Unified client dashboard (`calculateCompletion()`, profile summary cards, `My Job Posts`, `My Applications`, `My Home Tuitions`), resilient partial-error isolation & timeouts. Lacks dedicated Employer Recruitment Dashboard, Candidate ATS Tracker, Saved Jobs, Interviews, or Analytics. | **PARTIAL — extend** |
| **Messaging & Email** | `src/model/Message.ts`, `/api/messages/**`, `/api/user/can-message`, `src/lib/email.ts` | In-app threaded replies (`replyToMessageId`), unread count, `checkEndpointRateLimit` (`30/min`), HTML-escaped vacancy email alerts via Gmail Nodemailer. **Defect:** `GET /api/messages` lacks `.trim().toLowerCase()` normalization on `receiverEmail`. | **PARTIAL / DEFECTIVE** |
| **Tests & CI Verification** | `tests/security.test.mjs`, `tests/runtime-security.test.mjs`, `tests/stage1-regression.test.mjs` | Automated Node test runner suite (`16` regression assertions passing). | **EXISTS — extend** |
