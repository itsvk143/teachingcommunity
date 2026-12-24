# Stage 1 Security & Privacy Fix Report

## 1. Original Issues
1. Public `GET` APIs (`/api/teachers`, `/api/non-teachers`, `/api/coaching`, `/api/schools`, `/api/consultants`, `/api/hometuition`) and SSR list pages (`/teacherspublic`, `/nonteacherspublic`, `/coaching`, `/schools`) returned raw email addresses, phone numbers, WhatsApp numbers, unmasked dates of birth, `ctc`, `currentEmployeeCode`, `previousEmployeeCodes`, `resumeLink`, and student/parent contact numbers to unauthenticated visitors even when `contactVisibility === 'hr_only'` or `dobVisibility === 'hr_only' | 'mask_year'`.
2. `TeachersPublicClient.jsx` and `NonTeachersClient.jsx` displayed raw candidate emails on public directory cards/tables; `coaching/[id]/page.jsx:82-86` rendered `coaching.email` even when `contact_visibility === 'hr_only'`.
3. `GET /api/vacancies/[id]` returned unapproved draft vacancies (`isApproved: false`) to anonymous callers.
4. Public directory `?email=` query parameters could be used to look up/probe any email without owner/admin authorization, and `/api/parents`, `/api/students`, `/api/hometuition` lacked rate limits against bulk extraction.
5. `Teachers` and `Schools` detail SSR pages performed full-collection `find({}).lean()` scans when given non-24-hex IDs.

## 2. Root Cause
- Contact/privacy filtering was implemented only in client UI components (`TeacherProfileView`, `ContactReveal`, `ContactRevealCard`) rather than server-side before serializing JSON or React Server Component props.
- `Coaching`/`School`/`Consultant` recruiter roles were checked purely by session role string in detail views without verifying actual non-suspended DB organization ownership.

## 3. Exact Fixes & Affected Files
- **Created `src/lib/privacy.ts`:** Centralized server-side `getViewerAccess()`, `checkEndpointRateLimit()`, `getClientIp()`, `sanitizeTeacherListItem()`, `sanitizeTeacherDetail()`, `sanitizeNonTeacherListItem()`, `sanitizeNonTeacherDetail()`, `sanitizeCoachingRecord()`, `sanitizeSchoolRecord()`, `sanitizeConsultantRecord()`, `sanitizeHomeTuitionRecord()`.
- **Organization & Recruiter Verification:** `getViewerAccess()` checks `checkUserSuspension()` and verifies DB ownership (`is_approved: { $ne: false }`) for `coaching`, `school`, and `consultant` accounts before granting `isAuthorizedRecruiter` access to `hr_only` contacts.
- **API Routes Modified:**
  - `src/app/api/teachers/route.ts`, `src/app/api/teachers/[id]/route.ts`
  - `src/app/api/non-teachers/route.ts`, `src/app/api/non-teachers/[id]/route.ts`
  - `src/app/api/coaching/route.ts`, `src/app/api/coaching/[id]/route.ts`
  - `src/app/api/schools/route.ts`, `src/app/api/schools/[id]/route.ts`
  - `src/app/api/consultants/route.ts`, `src/app/api/consultants/[id]/route.ts`
  - `src/app/api/hometuition/route.ts`, `src/app/api/hometuition/[id]/route.ts`
  - `src/app/api/parents/route.ts`, `src/app/api/students/route.ts`
  - `src/app/api/vacancies/[id]/route.ts` (drafts hidden unless owner/admin)
  - `src/app/api/messages/route.ts` (supports `receiverId` + `receiverType` server lookup so messages work even when candidate email is omitted from client)
  - **Created `src/app/api/hometuition/[id]/enquire/route.ts`:** Controlled rate-limited in-app enquiry endpoint replacing raw public `tel:` phone exposure.
- **Frontend / SSR Pages Modified:**
  - `src/app/teacherspublic/page.jsx`, `TeachersPublicClient.jsx`, `teacherspublic/[id]/page.jsx`, `src/components/TeacherProfileView.jsx`
  - `src/app/nonteacherspublic/page.jsx`, `NonTeachersClient.jsx`, `src/components/NonTeacherProfileView.jsx`
  - `src/app/coaching/page.jsx`, `coaching/[id]/page.jsx`
  - `src/app/schools/page.jsx`, `schools/[id]/page.jsx`
  - `src/app/hometuition/page.jsx`, `hometuition/[id]/page.jsx`, `hometuition/new/page.jsx`

## 4. Database Models Affected
- `src/model/HomeTuition.ts`: Added optional `allowDirectContact` (default `false`) and `contactPreference` (`'in_app' | 'phone' | 'both'`, default `'in_app'`). Student requirement phone numbers remain owner/admin-only regardless of preference.

## 5. Tests Performed & Before/After Results
- Verified via `tests/stage1-regression.test.mjs` and isolated `MongoMemoryServer` + Playwright staging run (`stage1_staging_verify.mjs`):
  - **Before:** Anonymous `GET /api/teachers/[id]` and `GET /api/hometuition` returned full emails, phones, `ctc`, `resumeLink`, `currentEmployeeCode`, and student contact numbers.
  - **After:**
    - Anonymous `/api/teachers` & `/api/teachers/[id]` omit `email`, `phone`, `resumeLink`, `ctc`, `currentEmployeeCode` and mask DOB year (`15/05/XXXX`).
    - Authorized HR sees `hr_only` contacts; unapproved coaching orgs and suspended accounts are denied.
    - Anonymous `/api/hometuition` & Student posts omit `contact` and `userEmail`; `POST /api/hometuition/[id]/enquire` delivers enquiry to parent inbox (`201`).
    - Anonymous `GET /api/vacancies/[id]` for unapproved draft returns `404`.

## 6. Remaining Limitations & Risk Assessment
- Rate limiting (`SENSITIVE_RATE_LIMIT_STORE` Map) is per-instance in memory; distributed serverless traffic across Vercel regions would benefit from Redis/Upstash rate limiting in a later stage.
- Public list pages sanitize top 1,000 records cleanly, while full server-side paginated directory filtering remains a scalability improvement for Stage 2.
- **Risk:** Low — all existing authorized owner, admin, and HR workflows remain preserved and verified.
