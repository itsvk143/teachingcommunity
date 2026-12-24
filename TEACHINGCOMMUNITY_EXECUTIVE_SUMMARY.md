# TeachingCommunity — Executive Product & Codebase Audit Summary

**Project:** TeachingCommunity (`/Users/laxmikumari/Desktop/web/teachingcommunity`)  
**Live Site:** `https://teachingcommunity.vercel.app/`  
**Audited Commit:** `2b11fe4` (`main`, `backup/pre-remediation` at `9ac7d57`)  
**Audit Nature:** Strictly Read-Only Codebase, Database, Security, UI/UX, Gap & Live Production Audit.

---

## 1. Overall Assessment & Readiness Snapshot

TeachingCommunity already has a **functional Next.js 15 App Router + MongoDB/Mongoose multi-stakeholder directory & job portal foundation** with hardened core authentication, middleware, and API security remediation in place. However, relative to its long-term vision (**India's unified LinkedIn + Naukri.com + Education Marketplace**), the platform currently implements **core directories, basic job posting/applying, 1:1 messaging, and institute reviews**, while major community, ATS, tutor-supply, library, and privacy layers are either **incomplete, broken in key flows, UI-only, or not yet built**.

### Overall Counts Directly Observed
- **App Router Pages Audited:** **62** page routes (`71/71` build routes)
- **Backend API Routes Audited:** **44** route handlers under `src/app/api/**`
- **Database Models Audited:** **14** Mongoose schemas (`User`, `Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `Vacancy`, `Application`, `HomeTuition`, `ParentProfile`, `StudentProfile`, `Message`, `Discussion`, `Counter`)
- **Stakeholder Roles Audited:** **10** roles in `User.js` enum (`user`, `admin`, `hr`, `coaching`, `consultant`, `teacher`, `non-teacher`, `school`, `parent`, `student`)
- **Live Data Footprint (`https://teachingcommunity.vercel.app/`):** `195` Teachers, `15` Coaching Institutes, `16` Active Vacancies, `2` Consultants, `1` School, `0` Non-Teaching Staff, `0` Home Tuitions

---

## 2. Direct Answers to Your Five Core Questions

### 1) What Have I Already Built?
- **Multi-Stakeholder Directory Platform:** Onboarding, editing, public directories, and detailed profile views for **Teachers**, **Non-Teaching Staff**, **Coaching Institutes**, **Schools**, and **Job Consultants**, plus **Parent** & **Student** profile dashboards and a **Home Tuition** requirement board.
- **Vacancy & Application MVP:** Job posting with subject openings & selection process tags, admin approval workflow, Gmail SMTP broadcast alerts (`nodemailer`), and 1-click applications (`Application` model) visible on `/dashboard`.
- **1:1 Messaging & Institute Reviews:** Role-restricted `/inbox` messaging with unread indicator (`Header.tsx`), plus coaching/school star reviews split by `general` vs `staff` with owner replies.
- **Community Discussion Board:** Role-scoped discussions with nested replies and up/down votes.
- **Admin Control Panel:** Mobile-responsive admin dashboard (`/admin`) and CRUD/verification moderation panels across all modules.
- **Production Auth & Security Baseline:** NextAuth (Google + Credentials), Edge Middleware, RBAC helpers, `pickAllowedFields`, ReDoS-safe regexes, XSS-escaped emails, and user suspension support.

### 2) What Is Working Right Now?
- **Build & Automated Security Regression:** `npm run lint` (`0` errors, `1` unused-var warning), `npx tsc --noEmit` (`0` errors), `npm run build` (`71/71` pages), and `tests/security.test.mjs` + `tests/runtime-security.test.mjs` (`10/10` pass).
- **Live Edge Security & Auth:** `/api/debug-env` is gone (`404`); `/admin`, `/dashboard`, `/inbox`, `/teachersadmin`, `/nonteachersadmin` redirect unauthenticated users (`307`); `/api/admin/stats`, `/api/parents`, `/api/students`, `/api/messages` return `401` when unauthenticated.
- **Responsive Layouts:** `0` horizontal overflows across all **45 live viewport tests** (`1440px`, `1280px`, `768px`, `390px`, `360px`) and all **19 desktop routes**.
- **Public Directories & Profiles:** Teachers (`195`), Coaching (`15`), Schools (`1`), Consultants (`2`), and Vacancies (`16`) APIs serve data cleanly; `/dashboard` resilient multi-fetch loader with 10s timeouts and retry works properly.

### 3) What Is Incomplete or Broken?

**Critical / High Functional & Architectural Bugs Found:**
1. **Broken Employer Applicant Viewer (`src/app/dashboard/page.js:687`):** Clicking "Applicants" on a posted job navigates to `/jobs/${job._id}/applicants`, which **returns 404** (page only exists at `/admin/vacancies/[id]/applicants` and checks `role === 'admin'`). Non-Teacher applicants also show `profile: null` in `api/vacancies/[id]/applicants`.
2. **Broken Discussion Categories (`src/model/Discussion.ts:48`):** Schema enum only permits 7 categories (`General`, `Teacher`, `Non-Teacher`, `Coaching`, `School`, `Home Tuition`, `Other`), causing posts for `Parents`, `Student`, `Consultant`, `NEET/JEE`, `BOARD`, etc. to fail Mongoose validation. Reply & vote endpoints also bypass role-category authorization.
3. **Broken Coaching Rating Aggregation (`Coaching.ts` vs `api/coaching/[id]/review/route.ts:67,81`):** Review endpoint updates `platform_reviews_count` and `platform_reviews_rating`, which are absent from `CoachingSchema` and silently dropped.
4. **`can-message` & Teacher Detail Ownership Lookup Bug:** Queries `ParentProfile.exists({ email })` and `StudentProfile.exists({ email })` instead of `{ userEmail }`.
5. **UI-Only Placeholder Modules:** `/contact` form uses fake `setTimeout` + `alert()`; `/library` is "Coming Soon" with 9 dead buttons and external links (`cvksir.in`, Google Forms); `TeacherDetail.jsx:204` has a dead `/teacher` link.
6. **Public Privacy & Contact Leaks (`HIGH`):** Public `GET` APIs (`/api/teachers`, `non-teachers`, `coaching`, `schools`, `consultants`, `hometuition`) return raw emails/phones regardless of `contactVisibility === 'hr_only'`. `TeachersPublicClient` prints emails directly on cards, `coaching/[id]/page.jsx:82` prints email when `hr_only`, and `/hometuition` / `/students` / `/parents` expose parent/student phone numbers unauthenticated.
7. **Live Production SEO & Asset Defects:** Live `robots.txt` & `sitemap.xml` emit `http://localhost:3000` (`NEXTAUTH_URL` unset in prod); 7 page titles duplicate `"| Teaching Community"`; `/teacherspublic` has 2 broken `img` tags (`Hhh`, `Physics terminal` → `404` console errors); `/coaching` has 1 broken Google Drive `/view` logo; `/teacherspublic`, `/nonteacherspublic`, `/coaching`, `/schools` statically bake DB data at build time (`○`).
8. **Misleading Homepage Marketing Copy:** Claims `5000+` teachers (actual: `195`), `800+` partner institutes (actual: `16`), `1500+` vacancies / `4900+` category jobs (actual: `16`), Aadhaar/PAN verification, and subscriptions.
9. **Single-Role Bottleneck:** `User.role` holds 1 role string, preventing multi-stakeholder users (e.g. Teacher + Tutor + Coaching Owner) from getting consistent access across `/vacancies`, `/discussion`, and messaging.

### 4) What Features Are Missing to Achieve Your Vision?
- **LinkedIn Layer (`10/29` completely absent):** Connections, Followers, personalized Feed, rich Posts/Images/Docs, Groups, Events, Notifications Center, Endorsements/Recommendations, Profile Analytics.
- **Naukri / ATS Layer:** Real PDF/DOCX resume uploads & storage, Application status workflow (`Shortlisted`/`Interview`/`Rejected`), Job close/deadline controls, Saved Jobs, Job Alerts preferences, Server-side candidate/job matching.
- **Education Marketplace Layer:** **Dedicated Tutor Profiles & Tutor Search** (currently `/hometuition` is student/parent request-only with 30-day auto-delete), Colleges/Universities, EdTech/Publishers, Academic Service Providers (curriculum developers, authors, coordinators), real hosted Digital Library, Workshops/Courses.
- **Platform Essentials:** Password Reset, Signup Email Verification, Account Deletion, Global Unified Search, Privacy Policy (`/privacy`), Real-time Chat, and Payment/Subscription Billing.

### 5) What Should I Build Next? (Recommended Execution Order)
1. **Sprint 0 — Stabilize & Protect Privacy (Immediate):** Fix `/jobs/[id]/applicants` 404, `Discussion.ts` enum, `Coaching` review fields, `userEmail` lookup bugs, server-side `hr_only` & `hometuition` phone masking, dynamic rendering on directories, broken image URLs, and Vercel `NEXTAUTH_URL` for `sitemap.xml`/`robots.txt`.
2. **Phase 1 — Foundation:** Migrate `User` to multi-role (`roles[]`) + `ownerUserId` across schemas, add Password Reset & Email Verification, cloud file uploads (resumes/avatars), and global search.
3. **Phase 2 — Complete Recruitment & Home Tuition Two-Sided Loop:** Add Tutor profiles/discovery + safe enquiries to `/hometuition`, full ATS status management for employers, and replace `/contact` & `/library` stubs with real backend modules.
4. **Phase 3 — Professional Network Graph:** Connections, Follow, Feed, Groups, and Notifications Center.
5. **Phase 4 — Monetization & Matching Intelligence:** Subscriptions/verified KYC badges and algorithmic Teacher/Job/Tutor matching.

---

## 3. Complete List of Audit Deliverables Created

All 11 audit reports have been written to the project root:
1. [TEACHINGCOMMUNITY_EXECUTIVE_SUMMARY.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_EXECUTIVE_SUMMARY.md)
2. [TEACHINGCOMMUNITY_COMPLETE_PRODUCT_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_COMPLETE_PRODUCT_AUDIT.md)
3. [TEACHINGCOMMUNITY_PAGE_BY_PAGE_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_PAGE_BY_PAGE_AUDIT.md)
4. [TEACHINGCOMMUNITY_STAKEHOLDER_ROLE_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_STAKEHOLDER_ROLE_AUDIT.md)
5. [TEACHINGCOMMUNITY_LINKEDIN_GAP_ANALYSIS.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_LINKEDIN_GAP_ANALYSIS.md)
6. [TEACHINGCOMMUNITY_NAUKRI_GAP_ANALYSIS.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_NAUKRI_GAP_ANALYSIS.md)
7. [TEACHINGCOMMUNITY_EDUCATION_MARKETPLACE_GAP.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_EDUCATION_MARKETPLACE_GAP.md)
8. [TEACHINGCOMMUNITY_DATABASE_ARCHITECTURE_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_DATABASE_ARCHITECTURE_AUDIT.md)
9. [TEACHINGCOMMUNITY_SECURITY_PRIVACY_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_SECURITY_PRIVACY_AUDIT.md)
10. [TEACHINGCOMMUNITY_UI_UX_AUDIT.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_UI_UX_AUDIT.md)
11. [TEACHINGCOMMUNITY_PRODUCT_ROADMAP.md](file:///Users/laxmikumari/Desktop/web/teachingcommunity/TEACHINGCOMMUNITY_PRODUCT_ROADMAP.md)

**Unverified Areas (`NOT VERIFIED`):** Authenticated interactive browser mutations against live production (e.g., submitting live forms, OAuth consent flow, Gmail SMTP delivery in production, and admin actions on production DB records) were intentionally skipped to strictly uphold read-only safety constraints.
