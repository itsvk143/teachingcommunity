# Stage 1 Recruitment Workflow & Parent/Student Query Report

## 1. Original Issues
1. **Broken Applicant Link (404):** `src/app/dashboard/page.js:687` routed employers clicking `"Applicants"` to `/jobs/${job._id}/applicants`, a nonexistent route (`admin/vacancies/[id]/applicants` only existed for `role === 'admin'`).
2. **Missing Non-Teacher Profile Hydration:** `src/app/api/vacancies/[id]/applicants/route.ts` queried only `Teacher` by email, returning `profile: null` for all Non-Teaching applicants.
3. **Missing Organization Recruiter Check & Suspension Enforcement:** `api/vacancies/[id]/applicants/route.ts` checked `vacancy.postedBy === user.id` and role `admin|hr` without suspension checks or approved organization-owner matching.
4. **Parent/Student Field Query Mismatch (`Stage 1.5`):** `src/app/api/user/can-message/route.ts:28-29`, `src/app/api/messages/route.ts:108-109`, and `src/app/teacherspublic/[id]/page.jsx:81-82` queried `ParentProfile.exists({ email })` and `StudentProfile.exists({ email })` instead of `{ userEmail }`.

## 2. Root Cause
- Employer applicant view was never ported out of `/admin/vacancies/[id]/applicants`, and the dashboard used an obsolete `/jobs/...` URL.
- `ParentProfile` and `StudentProfile` schemas use `userEmail` as their identity key rather than `email`, causing multi-profile permission lookups to silently return `null`.

## 3. Exact Fixes & Affected Files
- **Created `src/app/vacancies/[id]/applicants/page.jsx`:** Employer/HR/Admin applicant management view with loading/error/empty states, search by name/email/city, filter by `All | Teaching | Non-Teaching | Profile Incomplete`, safe resume URL checks (`isSafeHttpUrl` from `src/lib/imageUtils.ts`), and links to public candidate profiles.
- **Modified `src/app/dashboard/page.js`:** Corrected line 687 route from `/jobs/${job._id}/applicants` to `/vacancies/${job._id}/applicants`.
- **Modified `src/app/api/vacancies/[id]/applicants/route.ts`:**
  - Enforces `requireAuth({ checkSuspension: true })`.
  - Validates `ObjectId`, authorizes `admin`, `hr`, direct `postedBy` owner, or verified Coaching/School/Consultant organization owner (matching approved org ID/email—never trusting spoofable `companyName` strings).
  - Hydrates both `Teacher` and `NonTeacher` profiles based on `vacancyCategory` / user role, handles deleted/missing user records safely (`Profile Unavailable`), and preserves backwards-compatible array JSON shape.
- **Modified Parent/Student Lookup Paths:**
  - `src/app/api/user/can-message/route.ts` (`{ userEmail: normalizedEmail }`)
  - `src/app/api/messages/route.ts` (`{ userEmail: normalizedUserEmail }`)
  - `src/app/teacherspublic/[id]/page.jsx` (`{ userEmail }`)

## 4. API Endpoints & Models Affected
- Endpoints: `GET /api/vacancies/[id]/applicants`, `GET /api/user/can-message`, `POST /api/messages`.
- Models read: `Vacancy`, `Application`, `Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `ParentProfile`, `StudentProfile` (zero schema changes required for this workflow).

## 5. Tests Performed & Before/After Results
- **Before:** Clicking `"Applicants"` from `/dashboard` hit HTTP 404; Non-Teaching applicants showed blank profile info; a Teacher holding a `ParentProfile` failed `/api/user/can-message` (`canMessage: false`).
- **After (Staging E2E & Regression):**
  - Job owner & `/vacancies/[id]/applicants` UI load **both** hydrated `Teacher` and `NonTeacher` applicants (`200`).
  - Unrelated coaching institute receives `403 Forbidden`; invalid ObjectId returns `400`.
  - Multi-profile teacher owning `ParentProfile` returns `{ canMessage: true }` from `GET /api/user/can-message`.

## 6. Remaining Limitations & Risk Assessment
- `ApplicationSchema` does not currently include an application `status` workflow (`Shortlisted` / `Interview` / `Rejected`); per Stage 1 scope, this is left documented for Stage 2 without altering application records.
- **Risk:** Low — `/admin/vacancies/[id]/applicants` remains intact for admin panel workflows.
