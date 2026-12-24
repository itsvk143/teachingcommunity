# TeachingCommunity — Security & Privacy Audit Report

**Audit Method:** Full source inspection of `src/middleware.ts`, `src/lib/auth.js`, `src/lib/security.ts`, all `44` routes in `src/app/api/`, all public SSR/client profile views, and live read-only probing of `https://teachingcommunity.vercel.app/`.

---

## 1. Security Posture Verified as Remediated (Working Properly)

1. **Edge Middleware (`src/middleware.ts`):** Active (`55.1 kB`), enforces JWT validation across `/admin/:path*`, `/dashboard/:path*`, `/inbox/:path*`, `/teachersadmin/:path*`, `/nonteachersadmin/:path*`. Live prod redirects unauthenticated requests (`307` to `/admin/login` or `/login?callbackUrl=...`).
2. **Removed Debug & Legacy Auth Endpoints:** `/api/debug-env` returns `404` live and in local build; `/api/admin/login` returns `410 Deprecated`.
3. **Auth & Suspension Enforcement (`src/lib/auth.js`, `src/lib/security.ts`):** Production `debug` off (`NODE_ENV === "development"`), fail-closed Google sign-in, indexed email lookup, suspension & `suspensionEndDate` checks in NextAuth (`authorize`, `signIn`, `jwt`, `session`) and API `requireAuth({ checkSuspension: true })`.
4. **Admin & Ownership Checks on Remediated APIs:** `/api/admin/stats`, `/api/admin/messages`, `/api/parents`, `/api/students`, `/api/messages`, `/api/vacancies/admin`, `/api/coaching/admin`, `/api/consultants/admin`, `/api/teachers/reorder` reject unauthenticated calls with `401`/`403`. Mass-assignment allowlists (`pickAllowedFields`), `isValidObjectId`, ReDoS-safe `escapeRegex`, and email `escapeHtml` are active.
5. **Fail-Safe DB Connection (`src/lib/dbConnect.ts`):** Throws when `MONGODB_URI` is missing (no localhost fallback).
6. **Verified Private Student/Parent Profile APIs:** `GET /api/parents` and `GET /api/students` (and their `[id]` routes) enforce strict `isOwnerOrAdmin` checks (`401`/`403` for unauthorized access — verified live `401` on `https://teachingcommunity.vercel.app/`).

---

## 2. Open Security & Privacy Findings (Verified in Current Codebase)

### HIGH SEVERITY

1. **PII / Contact Visibility Bypass in Public APIs & SSR (`contactVisibility: "hr_only"` Only Enforced in UI)**
   - **Files:**
     - `src/app/api/teachers/route.ts:57-77` & `src/app/api/teachers/[id]/route.ts:62-75`
     - `src/app/api/non-teachers/route.ts:58-75` & `src/app/api/non-teachers/[id]/route.ts:55-68`
     - `src/app/api/coaching/route.ts` & `src/app/api/coaching/[id]/route.ts`
     - `src/app/api/schools/route.ts` & `src/app/api/schools/[id]/route.ts`
     - `src/app/api/consultants/route.ts` & `src/app/api/consultants/[id]/route.ts`
     - `src/app/teacherspublic/TeachersPublicClient.jsx` (renders `teacher.email` openly on every public card)
     - `src/app/coaching/[id]/page.jsx:82-86` (renders `coaching.email` even when `contact_visibility === 'hr_only'`)
   - **Risk:** Even when a teacher or institute selects `"Only HR / Institutes can see my contact details"` (`hr_only`), public `GET` JSON APIs and Next.js RSC payloads serialize full `email`, `phone`, `whatsapp`, and `address` to anonymous unauthenticated callers. Anyone can scrape raw emails/mobile numbers regardless of privacy preference.

2. **Public Exposure of Minor/Student & Parent Contact Numbers on Home Tuition Routes**
   - **Files:**
     - `src/app/api/hometuition/route.ts:24-40` & `src/app/api/hometuition/[id]/route.ts:26-44`
     - `src/app/hometuition/page.jsx`, `src/app/hometuition/[id]/page.jsx`
     - `src/app/parents/page.jsx`, `src/app/students/page.jsx`
   - **Risk:** While `ParentProfile` and `StudentProfile` PII endpoints are properly protected (`401`), `HomeTuition` posts (used by Parents and Students, including `studentGender`, `classGrade`, `location`, and raw `contact` phone number) are publicly readable via `GET /api/hometuition` and `/students` / `/parents` / `/hometuition/[id]` without authentication. Exposing minors'/parents' direct phone numbers and home locations to unauthenticated web scrapers is a significant child/family privacy risk.

3. **Discussion Reply & Vote Endpoints Skip Role & Category Authorization Checks**
   - **Files:**
     - `src/app/api/discussions/[id]/reply/route.ts:13-85`
     - `src/app/api/discussions/[id]/vote/route.ts:13-96`
     - `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`
   - **Issue:** `GET /api/discussions` and `GET /api/discussions/[id]` strictly block users with `role === 'user'` (`403`) and restrict threads by allowed role categories. However, `POST .../reply` and `POST .../vote` only check `session?.user` + suspension — meaning an unassigned `'user'` or cross-role user can directly `POST` replies or votes onto restricted threads if they know the `id`.

4. **`GET /api/vacancies/[id]` Unauthenticated Read Bypass on Single Vacancy**
   - **Files:** `src/app/api/vacancies/[id]/route.ts:34-65` vs `src/app/api/vacancies/route.ts:50-62`
   - **Issue:** While `GET /api/vacancies` filters `{ isApproved: true }` unless admin/owner, `GET /api/vacancies/[id]` returns **any** vacancy by ID (including `isApproved: false` unapproved/pending drafts) without auth or approval filtering. Furthermore, `/vacancies` & `/vacancies/[id]` UI pages purport to restrict `unauthenticated`/`user`/`parent`/`student`, while the underlying API serves everything publicly.

### MEDIUM SEVERITY

5. **In-Memory Only Rate Limiting on `/api/signup` (`signup/route.js:7-22`) & No Rate Limiting Elsewhere**
   - **Issue:** On serverless Vercel deployments, a process-local `Map` (`signupRateLimitStore`) resets across cold starts/instances and does not protect `/api/messages`, `/api/discussions`, `/api/applications`, or credential login from brute-force or spam.

6. **Unbounded URL / Media Inputs (`photoUrl`, `resumeLink`, `logo_url`) Stored Without Protocol/Host Validation**
   - **Files:** `src/app/api/teachers/route.ts`, `teachers/[id]/route.ts`, `coaching/route.ts`
   - **Live Evidence:** Playwright audit of `https://teachingcommunity.vercel.app/teacherspublic` observed broken non-URL strings `"Hhh"` and `"Physics terminal"` stored in `photoUrl` and rendered into `<img src>`. While `isSafeHttpUrl` exists in `src/lib/security.ts`, it is **not enforced** on profile photo/resume/video link inputs.

7. **Cross-Collection Full-Table Scan Fallbacks on Public Detail Pages**
   - **Files:** `src/app/teacherspublic/[id]/page.jsx`, `src/app/schools/[id]/page.jsx:17`
   - **Issue:** Non-24-hex IDs trigger `Teacher.find({}).lean()` / `School.find({}).lean()`, loading the entire collection into Node server memory on public unauthenticated requests (DoS / memory pressure vector as data grows).

8. **Account-Recovery & Email Verification Absent**
   - **Files:** `src/lib/auth.js`, `src/app/api/signup/route.js`, `src/model/User.js`
   - **Issue:** `User` accounts created via `POST /api/signup` are not email-verified (`emailVerified` absent). Note that `src/lib/auth.js` checks `email_verified` safely for Google account linking, which prevents OAuth pre-hijacking, but credential signups cannot verify mailbox ownership or reset forgotten passwords securely.

9. **Unverified DELETE Endpoint Suspension Consistency**
   - **Files:** `src/app/api/teachers/[id]/route.ts:154`, `src/app/api/hometuition/[id]/route.ts:95`
   - **Issue:** `PUT` passes `{ checkSuspension: true }`, while `DELETE` calls `requireAuth()` without `{ checkSuspension: true }` (note: NextAuth `jwt`/`session` callbacks invalidate active sessions on suspension checks, though cached JWT windows could allow a suspended user's existing token to delete a record if `checkSuspension: true` isn't explicit).

### LOW SEVERITY

10. **Production SEO Leak of `http://localhost:3000` (`robots.txt` & `sitemap.xml`)**
    - Verified live on `https://teachingcommunity.vercel.app/robots.txt` and `/sitemap.xml`: missing `NEXTAUTH_URL` env variable in Vercel causes metadata/robots/sitemap to emit `http://localhost:3000`.
11. **Missing `Privacy Policy` Page (`/privacy`)**
    - Collected data includes minor student DOB/school/feedback and parent family info without a dedicated published Privacy Policy (`/terms` exists only).
12. **Auth Error UX Silent Failure (`src/app/(auth)/login/page.js`)**
    - Failed credential sign-in does not clearly render an inline user-facing error banner in UI.
