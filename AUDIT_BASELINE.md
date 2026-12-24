# AUDIT_BASELINE.md — Read-Only Baseline Audit

**Project:** `teachingcommunity` (Next.js 15.5.9 App Router, React 19, MongoDB + Mongoose 8.10, NextAuth 4.24.11)  
**Baseline Commit:** `9ac7d57` (`main`)  
**Backup Branch:** `backup/pre-remediation` (created prior to any code changes)  
**Working Tree Status at Baseline:** Clean (no uncommitted changes)  
**Node / npm:** `v22.24.0` / `10.9.9` (`node_modules` not yet installed in workspace)

---

## 1. Existing Architecture & Authentication Overview

### 1.1 Authentication Architecture
- **Primary Auth:** NextAuth (`src/app/api/auth/[...nextauth]/route.js`, `src/lib/auth.js`) using JWT session strategy.
  - **Providers:** `GoogleProvider` (`allowDangerousEmailAccountLinking: true`) and `CredentialsProvider` (`email` + `password` via `bcryptjs.compareSync`).
  - **Secret:** `authOptions.secret = process.env.JWT_SECRET`, while `.env` defines both `JWT_SECRET` and `NEXTAUTH_SECRET` (and `debug-env` checks `NEXTAUTH_SECRET`).
- **Parallel Admin Auth (Legacy/Dead):** `src/app/api/admin/login/route.ts` sets an unsigned static cookie `admin-auth=true`. Currently unused by `src/app/admin/login/page.jsx`, which calls `signIn('credentials', ...)`.
- **User Roles (`src/model/User.js`):**
  - Enum: `['user', 'admin', 'hr', 'coaching', 'consultant', 'teacher', 'non-teacher', 'school']` (missing `'parent'` and `'student'`, which are referenced in `/api/messages` and `/api/user/can-message`).
  - Suspension fields: `isSuspended: Boolean`, `suspensionEndDate: Date | null`.

### 1.2 Public vs. Protected App Router Pages
- **Public Pages:** `/`, `/login`, `/signup`, `/register`, `/contact`, `/library`, `/teacherspublic`, `/teacherspublic/[id]`, `/nonteacherspublic`, `/nonteacherspublic/[id]`, `/coaching`, `/coaching/[id]`, `/schools`, `/schools/[id]`, `/consultants`, `/consultants/[id]`, `/vacancies`, `/vacancies/[id]`, `/hometuition`, `/hometuition/[id]`, `/parents`, `/students`, `/discussion`, `/discussion/[id]`.
- **Authenticated User Pages:** `/dashboard`, `/inbox`, `/teachersadmin/new`, `/teachersadmin/[id]/edit`, `/nonteachersadmin/new`, `/nonteachersadmin/[id]/edit`, `/coaching/register`, `/coaching/[id]/edit`, `/schools/register`, `/schools/[id]/edit`, `/consultants/register`, `/consultants/[id]/edit`, `/parents/register`, `/parents/dashboard`, `/parents/[id]/edit`, `/students/register`, `/students/dashboard`, `/students/[id]/edit`, `/hometuition/new`, `/hometuition/[id]/edit`, `/vacancies/[id]/edit`, `/discussion/new`.
- **Admin-Only Pages:** `/admin`, `/admin/coaching`, `/admin/consultants`, `/admin/hometuition`, `/admin/messages`, `/admin/parents`, `/admin/schools`, `/admin/students`, `/admin/vacancies`, `/admin/vacancies/[id]/applicants`, `/teachersadmin`, `/teachersadmin/[id]`, `/nonteachersadmin`. *(Note: `/admin/login` is the admin login page and must remain accessible unauthenticated.)*

### 1.3 Key Business Workflows & Module Dependencies
- **Profile Registration & Editing:** Regular users register via `/register` or `/dashboard` and create/edit teacher profiles at `/teachersadmin/new` & `/teachersadmin/[id]/edit`, and non-teacher profiles at `/nonteachersadmin/new` & `/nonteachersadmin/[id]/edit`. Middleware must NOT block non-admin authenticated users from `/teachersadmin/new` or `/teachersadmin/[id]/edit` (same for `/nonteachersadmin`).
- **Role Sync:** `/api/user/sync-role` upgrades `'user'` accounts to specialized roles when profiles exist.
- **Dashboard Vacancy Deletion:** `src/app/dashboard/page.js:524` currently calls `DELETE /api/vacancies/admin` when an owner deletes their own vacancy! Locking `/api/vacancies/admin` to admins requires adding `DELETE /api/vacancies/[id]` (owner or admin) and updating `dashboard/page.js` to call it.
- **Applicants Route:** `src/app/dashboard/page.js` links to `/jobs/${job._id}/applicants`, whereas the existing applicants page is at `src/app/admin/vacancies/[id]/applicants/page.jsx` (and API `/api/vacancies/[id]/applicants`).

---

## 2. Verified Baseline Findings

### CRITICAL
1. **Middleware Ignored by Next.js** (`middleware.js:1-39`)
   - Located in project root rather than `src/middleware.js` (ignored when `src/` directory is used).
   - Wrong matcher `/teachers/:path*` (non-existent route; actual routes are `/teachersadmin` and `/nonteachersadmin`).
   - Redirects to non-existent `/unauthorized` route.
   - Logs decoded JWT via `console.log("MIDDLEWARE TOKEN:", token)` at line 10.
2. **Forgeable Admin Login & Empty Env Bypass** (`src/app/api/admin/login/route.ts:1-26`)
   - Sets unsigned static cookie `admin-auth=true` without `secure` or `maxAge`.
   - `username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD` succeeds when both env vars are `undefined`.
3. **Public Debug Endpoint Exposing Env & DB Errors** (`src/app/api/debug-env/route.ts:1-27`)
   - Unauthenticated `GET` leaks `MONGODB_URI` prefix, env var existence, `NODE_ENV`, and DB error messages.
4. **Unauthenticated Admin & Mutation API Routes**
   - `GET /api/admin/stats` (`src/app/api/admin/stats/route.ts:10-37`): No session or admin check.
   - `DELETE /api/teachers/[id]` (`src/app/api/teachers/[id]/route.ts:137-169`): No session or ownership/admin check.
   - `POST /api/teachers/reorder` (`src/app/api/teachers/reorder/route.ts:5-31`): No session or admin check.
   - `PUT`, `DELETE /api/non-teachers/[id]` (`src/app/api/non-teachers/[id]/route.ts:19-55`): No session or ownership/admin check.
   - `PUT /api/consultants/[id]` (`src/app/api/consultants/[id]/route.ts:41-73`): No session or ownership/admin check.
   - `PUT /api/vacancies/[id]` (`src/app/api/vacancies/[id]/route.ts:43-92`): No session or ownership/admin check.
   - `GET`, `PATCH`, `DELETE /api/vacancies/admin` (`src/app/api/vacancies/admin/route.ts:8-76`): No session or admin check.
   - `POST /api/teachers` (`src/app/api/teachers/route.ts:56-109`): Unauthenticated creation allowed.
   - `POST /api/non-teachers` (`src/app/api/non-teachers/route.ts:41-73`): Unauthenticated creation allowed.
   - `POST /api/coaching` (`src/app/api/coaching/route.ts:28-67`): Unauthenticated creation allowed.
   - `POST /api/consultants` (`src/app/api/consultants/route.ts:28-69`): Unauthenticated creation allowed.
5. **Broken Ownership Checks on Parent & Student Update APIs**
   - `PUT /api/parents/[id]` (`src/app/api/parents/[id]/route.ts:22-47`): Checks `if (!session)` only; any logged-in user can overwrite any parent's profile.
   - `PUT /api/students/[id]` (`src/app/api/students/[id]/route.ts:22-47`): Checks `if (!session)` only; any logged-in user can overwrite any student's profile.

### HIGH
6. **NextAuth Configuration Weaknesses** (`src/lib/auth.js:1-120`)
   - `debug: true` hardcoded (`line 50`).
   - `allowDangerousEmailAccountLinking: true` (`line 13`).
   - Google `signIn` callback fails open (`return true` in `catch` at `line 72-74`).
   - `CredentialsProvider` does not lowercase `credentials.email`, does not guard missing `user.password` (OAuth users), and does not enforce `isSuspended` / `suspensionEndDate` (`lines 25-43`).
   - Uses `process.env.JWT_SECRET` instead of `NEXTAUTH_SECRET || JWT_SECRET` (`line 119`).
7. **Unauthenticated Access to Private Profiles / Unapproved Vacancies / Discussions**
   - `GET /api/vacancies?postedBy=<id>` (`src/app/api/vacancies/route.ts:24-28`): Strips `isApproved: true` filter without checking caller identity.
   - `GET /api/discussions/[id]` (`src/app/api/discussions/[id]/route.ts:7-32`): Missing session/role check (unlike `GET /api/discussions` which blocks unauthenticated and `'user'` role).
   - `GET /api/parents?email=...` & `GET /api/students?email=...`: Unauthenticated lookup of user profiles by email.
   - `GET /api/vacancies/[id]/applicants` (`src/app/api/vacancies/[id]/applicants/route.ts:27`): `vacancy.postedBy === user.id` (works if string, fails if ObjectId).
   - `POST /api/messages` (`src/app/api/messages/route.ts`): Does not reject suspended users.
8. **Role Downgrade & Missing Role Enum Values**
   - `POST /api/teachers`, `/api/non-teachers`, `/api/coaching`, `/api/consultants`, `/api/schools`: Unconditionally overwrite `User.role` via `User.findByIdAndUpdate`, downgrading `admin`/`hr` users.
   - `src/model/User.js:7-11`: `role` enum omits `'parent'` and `'student'`; `email` lacks `lowercase: true`, `trim: true`, `required: true`.
   - `src/model/Message.ts:26`: `senderRole` enum omits `'parent'`, `'student'`, `'user'` even though `/api/messages` writes them.
   - `src/model/NonTeacher.ts:95-99`: `dobVisibility` enum is `['LECTURER', ...]` (copy-pasted from designation) with `default: 'everyone'`.
9. **Regex Injection (ReDoS) & Unbounded Collection Scan**
   - Unescaped `new RegExp(...)` in `src/app/api/teachers/route.ts:21,66`, `src/app/api/teachers/lookup/route.js:32`, `src/app/api/non-teachers/route.ts:15`, `src/app/api/coaching/route.ts:16`, `src/app/api/consultants/route.ts:16`, `src/app/api/schools/route.ts:20,24`, `src/app/api/vacancies/route.ts:132,135-137,140,159,165,179`.
   - `src/app/api/teachers/lookup/route.js:39`: Falls back to `Teacher.find({})` loading entire collection into memory.
10. **Mass Assignment in Update Routes**
    - Raw request bodies passed to `findByIdAndUpdate` in `/api/non-teachers/[id]`, `/api/consultants/[id]`, `/api/vacancies/[id]`, `/api/schools/[id]`, `/api/parents/[id]`, `/api/students/[id]`, `/api/hometuition/[id]`.
    - `PUT /api/teachers/[id]` allows changing `email` (ownership key).
11. **Signup Input Validation Missing** (`src/app/api/signup/route.js:5-24`)
    - Missing email format validation/normalization, password length check, try/catch, and rate limiting.
12. **Email HTML Injection** (`src/lib/email.ts:25-51`)
    - Raw interpolation of `jobTitle`, `companyName`, `city`, `state`, `location`, `jobType`, `salary`, `experience`, `description` into HTML email.
13. **Database Fallback Risk** (`src/lib/dbConnect.ts:18-24`)
    - Falls back to `mongodb://localhost:27017/coachingreview` when `MONGODB_URI` is missing outside production; fails in production.

### MEDIUM
14. **Homepage Client-Side Rendering** (`src/app/page.tsx:1`): Marked `"use client"` solely for one `useSession()` CTA button.
15. **Unoptimized Images & Oversized Assets** (`src/components/home/HeroSection.tsx:194`, `public/`): Raw `<img>` for hero carousel (`teacher.jpg` 377 KB, `coaching.jpg` 296 KB, `school.jpg` 282 KB, `hometution.jpg` 265 KB), `public/coachinglogo/chatainya.jpg` (948 KB), duplicate `logo.png` (183 KB × 3), filename space in `utkarsh .jpeg`.
16. **Admin Dashboard Premature Fetch & Mobile UX** (`src/app/admin/page.jsx:29-51,71`): Fetches `/api/admin/stats` before verifying admin role; `nonTeachers` missing in initial state; unused `Settings` import; sidebar `hidden md:flex` with no mobile toggle.
17. **SEO & Accessibility**
    - Duplicate `<h1>` in `src/components/Header.tsx:46` and `src/components/MobileNav.jsx:39`.
    - Missing `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/not-found.tsx`, `src/app/error.tsx`; minimal metadata in `src/app/layout.tsx`.
    - Footer in `src/app/page.tsx`: Logo links to `/contact` instead of `/`; `#` links for Help Center & Terms of Service; `<div>` social icons without links/labels.
    - Missing `aria-expanded`, `aria-haspopup`, `aria-label` in `Header.tsx` / `MobileNav.jsx`.
    - Typo `"HOMETUTION"` in `src/components/home/HeroSection.tsx:28`.

### LOW
18. **Code Hygiene**
    - Stale Pages Router / misplaced files: `src/app/api/teachers/[id].js`, `src/app/api/teachers/[slug].ts`, `src/app/api/teachers/[id]/edit/page.jsx`.
    - Duplicate UI component: `src/components/ui/button.jsx` alongside `src/components/ui/button.tsx` (note: `src/lib/indianCities.js` and `src/utils/indianCities.js` export different structures: `indianCities` vs `STATE_OPTIONS`/`CITIES_BY_STATE`, both actively imported).
    - Stray debug script `check_db.js` containing hardcoded email `trijalad@gmail.com`.
    - `tsconfig.json:37-38` includes nonexistent paths `src/app/teachers/[id]/edit/page.jsx` and `src/app/teachers/[id]/route.ts`.
    - Minor bug in `src/app/api/coaching/[id]/review/route.ts:199,201` (`platform_rating` vs `platform_reviews_rating`).
