# TeachingCommunity — Complete Product, Codebase & Architecture Audit

**Audit Date:** December 24, 2026  
**Repository:** `/Users/laxmikumari/Desktop/web/teachingcommunity` (Git commit `2b11fe4` on `main`, `backup/pre-remediation` at `9ac7d57`)  
**Live Deployment Audited:** `https://teachingcommunity.vercel.app/` (read-only HTTP & Playwright verification)  
**Audit Scope:** Strictly Read-Only across source code, database schemas, API routes, build/lint/test tools, and public production routes. No application files, database records, packages, or environment variables were modified.

---

## 1. Platform Technical Stack & Architecture Inventory

| Layer | Verified Implementation | Source Evidence |
|---|---|---|
| Framework | Next.js `15.5.9` (`^15.5.9` in `package.json`), App Router | `package.json`, `npm run build` output |
| UI / React | React `^19.0.0`, Tailwind CSS, `framer-motion ^12.23.24`, `lucide-react ^0.475.0`, Radix UI (`dialog`, `select`, `slot`) | `package.json`, `src/components/*` |
| Backend Runtime | Next.js Route Handlers (`44` API endpoints under `src/app/api/**`) | `src/app/api/` |
| Database / ORM | MongoDB + Mongoose `^8.10.0` (`14` schemas under `src/model/**`) | `src/lib/dbConnect.ts`, `src/model/` |
| Authentication | NextAuth.js `^4.24.11` (`GoogleProvider` + `CredentialsProvider`), JWT (`JWE`) sessions, `bcryptjs` | `src/lib/auth.js`, `src/app/api/auth/[...nextauth]/route.js` |
| Edge Authorization | Next.js Edge Middleware (`src/middleware.ts`, `55.1 kB` compiled) | `src/middleware.ts` |
| Security Helpers | Centralized helpers (`requireAuth`, `requireAdmin`, `isOwnerOrAdmin`, `escapeRegex`, `pickAllowedFields`, `escapeHtml`, `upgradeUserRoleSafely`, `checkUserSuspension`, `parsePagination`) | `src/lib/security.ts` |
| Email Service | `nodemailer ^7.0.12` (Gmail SMTP via `EMAIL_USER` / `EMAIL_PASS`) for vacancy broadcast alerts only | `src/lib/email.ts` |
| File / Media Storage | **None** (external URL strings stored on profiles, plus static files under `public/`) | `Teacher.ts` (`photoUrl`, `resumeLink`), `Coaching.ts` (`logo_url`), `package.json` |
| Payments / Billing | **None** | `package.json`, `src/app/api/` |
| Real-time / Search / Caching | **None** (polling `/api/messages/unread`, MongoDB regex/field queries, static Next.js build pages) | `Header.tsx`, `MobileNav.jsx`, `api/` |
| Automated Tests | Node test runner security regression suite (`tests/security.test.mjs`, `tests/runtime-security.test.mjs`) | `tests/` |

---

## 2. Complete System Inventory Counts (Directly Observed)

- **App Router Pages:** **62** page routes (`71/71` build entries including metadata/routes and `27`+ dynamic/static views)
- **Backend API Routes:** **44** route files across 14 domain groups (`admin`, `applications`, `auth`, `coaching`, `consultants`, `discussions`, `hometuition`, `messages`, `non-teachers`, `parents`, `schools`, `signup`, `students`, `teachers`, `user`, `vacancies`)
- **Mongoose Database Models:** **14** models (`User`, `Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `Vacancy`, `Application`, `HomeTuition`, `ParentProfile`, `StudentProfile`, `Message`, `Discussion`, `Counter`)
- **UI Components:** **29+** shared/domain/primitive components in `src/components/` and `src/components/ui/`
- **Registered Stakeholders / User Roles in Schema:** **10** enum values in `src/model/User.js` (`user`, `admin`, `hr`, `coaching`, `consultant`, `teacher`, `non-teacher`, `school`, `parent`, `student`)

---

## 3. Live Production vs. Homepage Statistics Reconciliation

During live read-only inspection of `https://teachingcommunity.vercel.app/`, public aggregate counts were compared against hardcoded marketing figures on the homepage and contact page:

| Metric | Marketing Copy Claimed | Marketing Source Location | Live API / DB Observed Count | Live Endpoint Checked |
|---|---|---|---|---|
| Registered Teachers | `5000+` | `src/components/home/HeroSection.tsx:113`, `StatsSection.tsx:8` | **195** | `GET /api/teachers?page=1&limit=1` (`pagination.total`) |
| Non-Teaching Staff | Not separately quantified | — | **0** | `GET /api/non-teachers?page=1&limit=1` (`pagination.total`) |
| Partner Institutes (Coaching + Schools) | `800+ Partner Institutes` (Homepage) / `500+ Institutes Listed` (Contact) | `StatsSection.tsx:9`, `src/app/contact/page.jsx:15` | **16** (`15` Coaching + `1` School) | `GET /api/coaching`, `GET /api/schools?page=1&limit=1` |
| Active Vacancies | `1500+ Active Vacancies` (Stats) / `4900+` sum across 6 cards (Categories) | `StatsSection.tsx:10`, `CategoriesSection.tsx:8-13` | **16** approved vacancies | `GET /api/vacancies` |
| Job Consultants | Not quantified | — | **2** | `GET /api/consultants` |
| Home Tuition Posts | Not quantified (`10k+ Students Helped` on Contact) | `src/app/contact/page.jsx:19` | **0** (30-day TTL auto-expiry active) | `GET /api/hometuition` |
| Cities Covered | `50+ Cities Covered` | `StatsSection.tsx:11` | Static marketing text | Hardcoded client array |

---

## 4. Master Feature Classification Matrix

Status legend:
- **IMPLEMENTED** — Complete and verified in code/build/live check.
- **PARTIALLY IMPLEMENTED** — Core functionality exists, missing key capabilities or has non-blocking gaps.
- **UI ONLY** — UI exists without working backend persistence/logic.
- **NOT IMPLEMENTED** — No implementation exists in codebase.
- **NOT VERIFIED** — Requires live authenticated credentials or non-read-only write against live prod.
- **BROKEN** — Concrete code defect causes runtime failure, 404, schema rejection, or silent data loss.

| Module | Feature | Status | Frontend Evidence | Backend Evidence | Database Evidence | Key Gap | Priority |
|---|---|---|---|---|---|---|---|
| Auth & Accounts | Email/Password & Google Sign-in | IMPLEMENTED | `src/app/(auth)/login/page.js`, `signup/page.js` | `src/lib/auth.js`, `api/signup/route.js` | `User.js` | No forgot-password, email verification, or `login` error banner UI | High |
| Auth & Accounts | Password Reset & Email Verification | NOT IMPLEMENTED | None | None | No token/expiry fields on `User.js` | Zero recovery flow if password forgotten; `User.js` lacks `emailVerified` | High |
| Auth & Accounts | Account Deletion / Deactivation | NOT IMPLEMENTED | None | None | `User.js` has suspension only | No self-service account deletion or data export | Medium |
| Role System | Multi-Stakeholder Roles & Profiles | PARTIALLY IMPLEMENTED | `src/app/register/page.jsx`, `dashboard/page.js` | `lib/security.ts` (`upgradeUserRoleSafely`), `api/user/sync-role` | `User.js` single string `role` | One user can own multiple profiles but holds only 1 active `User.role` | High |
| Teacher Directory | Registration, Edit, Public Directory & Detail | PARTIALLY IMPLEMENTED | `teacherspublic/*`, `teachersadmin/*`, `TeacherProfileView.jsx` | `api/teachers/*`, `api/teachers/lookup` | `Teacher.ts` | `/teacherspublic` statically cached at build time; unmasked contact data in API/cards; `TeacherDetail.jsx:204` dead `/teacher` link | High |
| Non-Teacher Directory | Registration, Edit, Directory & Detail | PARTIALLY IMPLEMENTED | `nonteacherspublic/*`, `nonteachersadmin/*`, `NonTeacherProfileView.jsx` | `api/non-teachers/*` | `NonTeacher.ts` | Statically built directory; 0 live records; contact exposure in public API JSON | Medium |
| Coaching Institutes | Registration, Rich Profile, Search & Reviews | PARTIALLY IMPLEMENTED | `coaching/*`, `CoachingProfileView.jsx` | `api/coaching/*`, `api/coaching/[id]/review` | `Coaching.ts` | Review aggregate update broken (`Coaching.ts` lacks `platform_reviews_count`/`rating` fields updated by API); email shown even when `hr_only` (`coaching/[id]/page.jsx`) | High |
| Schools | Registration, Multi-tab Profile & Reviews | PARTIALLY IMPLEMENTED | `schools/*`, `SchoolProfileView.jsx` | `api/schools/*`, `api/schools/[id]/review` | `School.ts` | Only 1 live school; detail fallback full-collection scan (`School.find({}).lean()`); statically built list | Medium |
| Consultants | Registration, Profile, Fee & Directory | PARTIALLY IMPLEMENTED | `consultants/*`, `ConsultantProfileView.jsx` | `api/consultants/*`, `api/consultants/admin` | `Consultant.ts` | Thin profile (no specializations/client placements); unmasked contact details publicly | Low |
| Recruitment / Jobs | Vacancy Creation, Approval & Email Alert | PARTIALLY IMPLEMENTED | `vacancies/VacanciesClient.jsx`, `admin/vacancies/page.jsx` | `api/vacancies/*`, `api/vacancies/admin`, `lib/email.ts` | `Vacancy.ts` | Unregistered users & parents/students blocked on `/vacancies` UI while `GET /api/vacancies` is public; no job expiry/close status | High |
| Recruitment / ATS | Job Application & Applicant Tracking | BROKEN / PARTIAL | `vacancies/[id]/page.jsx`, `dashboard/page.js:687`, `admin/vacancies/[id]/applicants/page.jsx` | `api/applications/route.ts`, `api/vacancies/[id]/applicants/route.ts` | `Application.ts` | `dashboard/page.js:687` links to nonexistent `/jobs/${job._id}/applicants` (404); no ATS status (shortlist/reject/interview), no resume attach, misses Non-Teacher profiles in applicant hydration | Critical |
| Home Tuition | Tuition Requirements Board (Student/Parent) | PARTIALLY IMPLEMENTED | `hometuition/*`, `parents/page.jsx`, `students/page.jsx` | `api/hometuition/*` | `HomeTuition.ts` | **No Tutor registration/profile/search exists**—only requirement posts! 30-day TTL leaves 0 live posts; contact numbers exposed publicly | High |
| Parents & Students | Profiles & Dedicated Dashboards | PARTIALLY IMPLEMENTED | `parents/*`, `students/*` | `api/parents/*`, `api/students/*` | `ParentProfile.ts`, `StudentProfile.ts` | `can-message` & `teacherspublic/[id]` query `{ email }` instead of `{ userEmail }`; student/parent public directory pages actually show HomeTuition posts | High |
| Community Forum | Role-Scoped Discussion, Replies & Voting | BROKEN / PARTIAL | `discussion/*` | `api/discussions/*` | `Discussion.ts` | `Discussion.ts` category enum only allows 7 values while UI/API allow 19 (e.g. `Parents`, `Student`, `NEET/JEE`, `Consultant` fail validation); reply/vote routes skip role-scope check | High |
| Direct Messaging | 1:1 Inbox, Unread Count & Admin Oversight | IMPLEMENTED | `inbox/page.jsx`, `admin/messages/page.jsx` | `api/messages/*`, `api/admin/messages/*` | `Message.ts` | Polling-only (`unread`); relies on email lookup; `can-message` bug blocks parents/students with inactive role | Medium |
| Reviews | Institute & School Reviews + Owner Reply | PARTIALLY IMPLEMENTED | `ReviewSection.jsx` | `api/coaching/[id]/review`, `api/schools/[id]/review` | `Coaching.ts`, `School.ts` | `Coaching` rating count/avg fields ignored by schema; Teacher/Consultant reviews do not exist | Medium |
| Digital Library | Exam Study Material Library | UI ONLY | `src/app/library/page.jsx` | None | None | "Coming Soon"; 9 inert category buttons; 3 external links (`cvksir.in`); external Google Form | Medium |
| Contact Us | Contact Form & Mission Page | UI ONLY | `src/app/contact/page.jsx` | None | None | Fake `setTimeout` + `alert("Message sent successfully!")`, zero backend persistence or email | Medium |
| LinkedIn Network | Connections, Feed, Posts, Follows, Groups | NOT IMPLEMENTED | None | None | None | Zero social graph or feed infrastructure | Strategic |
| Monetization | Subscriptions, Paid Listings, Featured Ads | NOT IMPLEMENTED | Marketing copy in `BentoFeatures.tsx:73` | None | None | No Stripe/Razorpay integration | Strategic |
| Verification | Identity/Aadhaar/PAN Verification | UI ONLY / MANUAL | Marketing copy in `BentoFeatures.tsx:55` | Admin manual `isVerified` toggles | Boolean flags | No automated KYC or document upload | Medium |
| SEO Infra | Sitemap, Robots, Metadata | BROKEN IN PROD | `layout.tsx`, `robots.ts`, `sitemap.ts` | App Router metadata | — | Live `robots.txt` & `sitemap.xml` emit `http://localhost:3000` (`NEXTAUTH_URL` unset in prod); 7 pages duplicate `"\| Teaching Community"` in `<title>` | Medium |

---

## 5. Technical Verification Results (Current Run)

| Check | Command | Outcome | Notes |
|---|---|---|---|
| ESLint | `npm run lint` | **PASS** (exit `0`) | 1 warning: `src/app/api/discussions/route.ts:70` (`_replies` unused) |
| TypeScript | `npx tsc --noEmit` | **PASS** (exit `0`) | 0 errors |
| Production Build | `npm run build` | **PASS** (exit `0`) | 71/71 pages compiled, Edge middleware `55.1 kB` |
| Security Tests | `node --test tests/security.test.mjs tests/runtime-security.test.mjs` | **PASS** (`10/10`) | Isolated unit/runtime regression checks pass |
| Live Site Audit | Playwright read-only across 19 routes & 5 viewports | **MIXED** | `0` horizontal overflows across 45 viewport checks; `/api/debug-env` 404, protected routes 401/307; **3 broken directory images** (`Hhh`, `Physics terminal`, Drive `/view` link), **`localhost:3000` in prod `sitemap.xml`/`robots.txt`**, slow `/students` (`5.47s`) |
