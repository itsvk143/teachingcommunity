# TeachingCommunity — Phased Product Roadmap

This roadmap transforms the verified existing codebase into India's unified professional network, recruitment platform, and education ecosystem (**LinkedIn + Naukri.com + Education Marketplace + Community**) while preserving existing user data and avoiding breaking rewrites.

---

## Immediate Pre-Phase Stabilization (Broken & High-Risk Fixes — Sprint 0)

Before adding new capabilities, resolve verified production bugs & privacy leaks:
1. **Fix Broken Links & Schema Bugs:**
   - Repair `src/app/dashboard/page.js:687` (`/jobs/${job._id}/applicants` → create `/vacancies/[id]/applicants` for owners/HR/admin) & `src/components/TeacherDetail.jsx:204` (`/teacher` → `/teacherspublic`).
   - Expand `Discussion.ts:48` `category` enum to match all 18 categories used by `discussion/new` and `api/discussions`, and add role/category authorization checks to `/api/discussions/[id]/reply` and `/vote`.
   - Add `platform_reviews_count` & update `platform_rating` on `Coaching.ts` (matching `api/coaching/[id]/review`).
   - Fix `ParentProfile.exists({ email })` → `{ userEmail }` & `StudentProfile` in `api/user/can-message/route.ts:28-29` and `teacherspublic/[id]/page.jsx`.
2. **Fix Privacy Leaks & Static Stale Cache:**
   - Mask `email`, `phone`, `whatsapp` server-side in `GET /api/teachers`, `non-teachers`, `coaching`, `schools`, `consultants`, `TeachersPublicClient`, and `coaching/[id]/page.jsx` when `contactVisibility === 'hr_only'` unless authorized.
   - Require authentication or masked relay contact on `/api/hometuition` so parent/minor student contact numbers are not scraped publicly.
   - Replace static build prerendering (`○`) + client 1000-doc caps with dynamic server search/pagination (`force-dynamic` or SSR search params), and eliminate `find({}).lean()` short-ID scans.
3. **Production Ops & SEO:**
   - Configure `NEXTAUTH_URL=https://teachingcommunity.vercel.app` on Vercel so `robots.txt`, `sitemap.xml`, and `metadataBase` stop emitting `http://localhost:3000`.
   - Remove duplicate `"| Teaching Community"` suffix in child metadata, add `/privacy` page, add `isSafeHttpUrl` check + broken Drive URL converter, wire `/contact` form to DB/email, add Password Reset + Email Verification.

---

## Phase 1 — Foundation: Unified Identity, Multi-Role Architecture & Global Search
- **Reuse:** `User.js`, `/dashboard`, `src/lib/security.ts`, `/register`, `CoachingProfileView`, `SchoolProfileView`, `TeacherProfileView`.
- **New / Changed Architecture:**
  - **DB:** Add `roles: { type: [String], default: ['user'] }`, `activeRole`, `emailVerified`, `resetToken` to `User.js` (keeping `role` synced for backward compatibility); add `ownerUserId: ObjectId (ref: 'User')` across `Teacher`, `NonTeacher`, `Coaching`, `School`, `ParentProfile`, `StudentProfile`, `HomeTuition`; create `OrganizationMember` model (allowing a School/Coaching to invite HR/Principals/Coordinators).
  - **Backend APIs:** Permission resolver `getUserEffectiveRoles(userId)` deriving access from union of `User.roles` + owned profiles; unified `/api/search?q=&type=&city=&subject=` with MongoDB text/compound indexes; cloud file upload signed URLs (S3 / R2 / Vercel Blob / Cloudinary) for avatars & resumes.
  - **Frontend:** Role switcher / unified workspace on `/dashboard`; global top search bar in `Header.tsx`; canonical slug URLs (`/teachers/[slug]`, `/coaching/[slug]`); remove hardcoded fake stats in `StatsSection.tsx` & `CategoriesSection.tsx` and drive them from cached `/api/stats/public`.
- **Priority:** Critical | **Complexity:** High | **Risks:** Dual-read fallback needed during gradual migration from email-keyed ownership to `ownerUserId` so zero existing records lose ownership.

---

## Phase 2 — Professional Network (LinkedIn Core)
- **Reuse:** `Discussion.ts` (upgrade or separate `Post`), `Message.ts`, `/inbox`, `Header.tsx` unread polling, `ReviewSection.jsx`.
- **New / Changed Architecture:**
  - **DB:** `Connection` (`requesterId`, `recipientId`, `status`), `Follow` (`followerId`, `targetType`, `targetId`), `Post` (rich text, media URLs, polls, article/repost refs, reactions `{like, celebrate, insightful}`), `Notification` (`userId`, `type`, `entityUrl`, `read`), `Group` (`name`, `category`, `members[]`, `moderators[]`).
  - **Backend APIs:** `/api/connections/*`, `/api/follows/*`, `/api/feed` (ranked paginated stream), `/api/posts/*`, `/api/notifications/*`, upgrade `/api/messages` to thread by `userId` (`conversationId`) with Pusher/Ably or SSE real-time updates + allow all verified roles to connect & message connections.
  - **Frontend:** Personalized `/feed` home for logged-in users, `/network` connection manager, Connect/Follow buttons on all directories, rich post composer (with images/PDFs), Notification bell drawer in `Header.tsx`, upgraded chat-style `/inbox`.
- **Priority:** High | **Complexity:** High | **Risks:** Moderation/spam volume increases once feed & messaging open up — require persistent Redis/Upstash rate limiting and reporting tools.

---

## Phase 3 — Recruitment Marketplace & ATS (Naukri.com Parity)
- **Reuse:** `Vacancy.ts`, `Application.ts`, `api/vacancies/*`, `api/applications`, `src/lib/email.ts`, `/vacancies`, `/dashboard`.
- **New / Changed Architecture:**
  - **DB:** Expand `Application.ts` with `status` (`Applied | Viewed | Shortlisted | Interview | Offered | Rejected`), `resumeUrlSnapshot`, `coverNote`, `recruiterNotes`, `stageHistory[]`; add `SavedVacancy` and `JobAlert` models; add `status` (`Open | Paused | Closed`), `deadline`, `minExpYears`, `maxExpYears`, `qualificationsRequired[]` to `Vacancy.ts`.
  - **Backend APIs:** Server-side paginated/filtered `GET /api/vacancies` (publicly browsable by guests/students too, apply gated to eligible candidate roles); `PATCH /api/applications/[id]/status`; hydrate **both** `Teacher` and `NonTeacher` profiles in `/api/vacancies/[id]/applicants`; candidate directory server-side search API (`/api/candidates/search`) with experience, CTC, verified badge, and resume filters.
  - **Frontend:** Dedicated `/vacancies/[id]/applicants` Kanban/list ATS pipeline for employers (`coaching`, `school`, `consultant`, `hr`, `admin`); Saved Jobs & Alerts tab in `/dashboard`; PDF resume upload + viewer; candidate application timeline tracking.
- **Priority:** High | **Complexity:** Medium-High | **Risks:** Must keep legacy `Application` documents valid by defaulting `status: 'Applied'`.

---

## Phase 4 — Complete Education Marketplace
- **Reuse:** `HomeTuition.ts`, `Coaching.ts`, `School.ts`, `Consultant.ts`, `ParentProfile.ts`, `StudentProfile.ts`, `Teacher.ts`.
- **New / Changed Architecture:**
  - **DB:**
    - `TutorProfile` (separate from or linked cleanly to `Teacher`: subjects, boards `CBSE/ICSE/IB/State`, class levels, online/offline availability slots, hourly/monthly fee, demo video, service radius/pincodes).
    - `TuitionEnquiry` (tutor applies to `HomeTuition` request, or parent sends direct enquiry to `TutorProfile` without exposing raw phone numbers publicly).
    - Extend Directory models (`College`, `EdTechProvider`, `TrainingOrg`) and `ServiceProviderProfile` (Academic Coordinators, Curriculum Developers, Question Creators, Content Writers, Counsellors, Authors) — either via generalized `Organization` / `ServiceProfile` or typed discriminators.
    - Replace auto-delete TTL on `HomeTuition.ts` with `status: 'Active' | 'Expired' | 'Fulfilled'` + renewal email reminder.
  - **Backend & Frontend:** Dual-sided `/hometuition` marketplace (**Browse Verified Tutors** tab + **Browse Tuition Requests** tab); `/services` directory for academic freelance/consulting talent; `/colleges` directory; safe in-app enquiry flow protecting student/parent phone numbers until accepted.
- **Priority:** High | **Complexity:** Medium-High | **Risks:** Child/minor safety requires keeping all Student profile details private and parent contacts masked until verified match.

---

## Phase 5 — Knowledge Ecosystem & Monetization (`/library`, Events, Billing)
- **Reuse:** `/library` page shell, `CoachingProfileView` / `SchoolProfileView` verified badges, `BentoFeatures.tsx` verified/subscription product vision.
- **New / Changed Architecture:**
  - **DB:** `LibraryMaterial` (`title`, `category` [NEET/JEE/CBSE/Olympiad/Coaching notes], `subject`, `board`, `fileUrl`, `uploadedBy`, `approved`, `downloads`, `upvotes`), `Event` (webinars, hiring fairs, workshops + registrations), `SubscriptionPlan` & `PaymentTransaction` (Razorpay/Stripe for India/global).
  - **Backend & Frontend:** Build real `/library` upload/moderation/search/download APIs replacing Google Form + inert buttons; author attribution back to Teacher/Coaching profiles; paid institute recruitment plans, featured directory placements, and verified KYC workflows (document upload reviewed by Admin).
- **Priority:** Medium | **Complexity:** Medium-High | **Risks:** Copyright moderation required for third-party coaching brand materials (`FIITJEE`, `Allen`, `Resonance`, etc.).

---

## Phase 6 — Intelligence & Matching Engine
- **Reuse:** Structured `Teacher` / `NonTeacher` / `TutorProfile` / `Vacancy` / `HomeTuition` tags.
- **New Capabilities:**
  - Deterministic weighted matching first (subject + board/exam + numeric experience + salary band + city/preferred-state overlap) powering **Recommended Jobs**, **Recommended Candidates for Vacancy**, and **Best-Matched Tutors for Home Tuition**.
  - Vector embeddings / LLM profile-summary & resume-parser assist (e.g., parse uploaded PDF CV into `Teacher`/`NonTeacher` structured fields cleanly during onboarding).
- **Priority:** Strategic (Post-Phase 4) | **Complexity:** High | **Risks:** Matching accuracy depends on normalizing free-text fields (`experience`, `subject`, `city`, `board`) in Phases 1–4 first.
