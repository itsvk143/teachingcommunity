# TeachingCommunity — Page-by-Page Audit

This report audits all **62** App Router page routes in `src/app/`, verified against source code and live read-only browser/HTTP inspection on `https://teachingcommunity.vercel.app/` (desktop `1440px` + mobile `360px`–`1280px`).

---

## 1. Live Public Route Verification Summary (`https://teachingcommunity.vercel.app/`)

| Route | HTTP Status | Load Time (`networkidle`) | `<h1>` Count | Console / Network Errors | Broken Images | Issues Found |
|---|---:|---:|---:|---|---|---|
| `/` | 200 | 2443 ms | 1 (`Find Your Place in Education.`) | None | 0 | Hardcoded stats (`5000+`, `800+`, `1500+`), Categories job sum mismatch (`4900+`), categories ignore filter params |
| `/vacancies` | 200 | 2229 ms | **0** (Unauth gate uses `<h2>`) | None | 0 | **Duplicate `<title>` suffix**; unauth & `user`/`parent`/`student` blocked from viewing jobs in UI |
| `/hometuition` | 200 | 2225 ms | 1 (`Home Tuitions`) | None | 0 | Shows `0` posts (TTL expiry); only requirement board—no tutor profiles |
| `/schools` | 200 | 2670 ms | 1 (`Partner Schools`) | None | 0 | **Duplicate `<title>` suffix**; statically baked at build time (`○`) |
| `/coaching` | 200 | 2704 ms | 1 (`Coaching & HR Directory`) | None | **1** | **Duplicate `<title>` suffix**; 1 broken Google Drive `/view` logo image; statically baked at build time (`○`) |
| `/teacherspublic` | 200 | 2487 ms | 1 (`Teacher Directory`) | **2 HTTP 404s** | **2** | **Duplicate `<title>` suffix**; broken `img` tags (`Hhh`, `Physics terminal`); exposes `teacher.email` publicly on cards; statically built (`○`) |
| `/nonteacherspublic` | 200 | 1757 ms | 1 (`Non-Teaching Staff`) | None | 0 | **Duplicate `<title>` suffix**; 0 live records; statically built (`○`) |
| `/consultants` | 200 | 2691 ms | 1 (`Job Consultants Directory`) | None | 0 | Working client directory (2 live consultants) |
| `/students` | 200 | **5466 ms** | 1 (`Student Requirements`) | None | 0 | Displays `HomeTuition?role=Student` (not Student profiles); slow cold response |
| `/parents` | 200 | 2379 ms | 1 (`Parent Requirements`) | None | 0 | Displays `HomeTuition?role=Parent` |
| `/discussion` | 200 | 2805 ms | **0** (Unauth gate uses `<h2>`) | None | 0 | Unauth & `user` role see restricted card; zero `<h1>` when gated |
| `/library` | 200 | 1703 ms | 1 (`Digital Library`) | None | 0 | **Duplicate `<title>` suffix**; Coming Soon UI only; 9 dead buttons + 3 external `cvksir.in` links |
| `/contact` | 200 | 1687 ms | 1 (`Get in Touch`) | None | 0 | Contact form is fake `setTimeout` + `alert()` (`UI ONLY`); hardcoded `500+` / `10k+` |
| `/login` | 200 | 2240 ms | 1 (`Log in`) | None | 0 | Missing visual error alert on failed login; no "Forgot Password" flow |
| `/signup` | 200 | 2216 ms | 1 (`Sign up`) | None | 0 | Ignores `callbackUrl` query parameter passed by `/register` |
| `/register` | 200 | 1715 ms | 1 (`Join Our Community`) | None | 0 | 7 stakeholder cards work cleanly |
| `/terms` | 200 | 1957 ms | 1 (`Terms of Service`) | None | 0 | Renders cleanly (no `/privacy` page exists) |
| `/unauthorized` | 200 | 2421 ms | 1 (`Access Denied`) | None | 0 | **Duplicate `<title>` suffix** |
| `/admin/login` | 200 | 2461 ms | 1 (`Admin Login`) | None | 0 | Uses NextAuth credentials cleanly |
| `/robots.txt` | 200 | — | — | — | — | Outputs `Sitemap: http://localhost:3000/sitemap.xml` (`NEXTAUTH_URL` missing in prod) |
| `/sitemap.xml` | 200 | — | — | — | — | Outputs `<loc>http://localhost:3000/...</loc>` for all 13 routes |

---

## 2. Detailed Route-by-Route Source Code Audit (All 62 Pages)

### A. Marketing, Info & Static Pages
1. **`/` (`src/app/page.tsx`)** — Server Component wrapping `HeroSection`, `StatsSection`, `BentoFeatures`, `CategoriesSection`, `TestimonialsSection`, `HomeCtaButton`, and Footer.
   - *Works:* Carousel UI (`7` stakeholder slides with optimized `parent.jpg`/`student.jpg`), quick action cards, footer links (`/`, `/teacherspublic`, `/vacancies`, `/nonteacherspublic`, `/contact`, `/terms`, `/discussion`).
   - *Gaps/Bugs:* Hardcoded stats (`StatsSection.tsx:8-11`), mismatched category vacancy numbers (`CategoriesSection.tsx:8-13` = `4900+` vs `1500+`), claims Aadhaar/PAN verification & subscriptions (`BentoFeatures.tsx:55,73`) that are unbuilt; category cards do not pass filter params to `/vacancies`.
2. **`/contact` (`src/app/contact/page.jsx`)** — Mission page + form.
   - *Gap (`UI ONLY`):* Form submit uses `setTimeout` + `alert()` without sending email or saving to DB (`contact/page.jsx:50-60`). Hardcodes `500+ Institutes Listed`, `10k+ Students Helped`.
3. **`/library` (`src/app/library/page.jsx`)** — Resource hub placeholder.
   - *Gap (`UI ONLY`):* "Coming Soon" banner; `Contribute Material` links to external `docs.google.com/forms/...`; only `NEET`, `JEE MAINS`, `JEE ADVANCE` link out to `https://cvksir.in/...`; remaining 9 category buttons (`CLASS 10 CBSE`, `CLASS 12 CBSE`, `OLYMPIAD`, `IMPORTANT BOOKS`, `NEET & JEE PYQ`, `FIITJEE`, `RESONANCE`, `AAKASH`, `NARAYANA`, `ALLEN`) have no click actions.
4. **`/terms` (`src/app/terms/page.tsx`)** — Minimal 3-paragraph Terms of Service page. **No Privacy Policy page (`/privacy`) or FAQ/Help Center (`/help`, `/faq`) exists.**
5. **`/unauthorized` (`src/app/unauthorized/page.tsx`)** — Clean access-denied page; metadata duplicates `"| Teaching Community"`.

### B. Authentication & Onboarding Routes
6. **`/login` (`src/app/(auth)/login/page.js`)** — Credentials + Google OAuth sign-in.
   - *Gaps:* Fails to show visible error banner if `signIn("credentials", { redirect: false })` returns an error (only checks error in console or URL); no "Forgot Password".
7. **`/signup` (`src/app/(auth)/signup/page.js`)** — Account creation (`POST /api/signup`) + Google OAuth.
   - *Gap:* Redirects to `/login` regardless of `callbackUrl` set by `/register`.
8. **`/register` (`src/app/register/page.jsx`)** — Hub with 7 stakeholder creation cards; redirects unauthenticated users to `/signup?callbackUrl=...`.

### C. Directories & Stakeholder Profiles
9. **`/teacherspublic` (`src/app/teacherspublic/page.jsx`, `TeachersPublicClient.jsx`)**
   - *Bug / Privacy:* No `export const dynamic = 'force-dynamic'`, so `npm run build` bakes it statically (`○`, stale after deployments unless rebuilt). Server Component queries `Teacher.find({}).limit(1000)` and `TeachersPublicClient` renders `teacher.email` directly on every card ignoring `contactVisibility`. Invalid `photoUrl` entries (`Hhh`, `Physics terminal`) cause live HTTP 404 image requests.
10. **`/teacherspublic/[id]` (`src/app/teacherspublic/[id]/page.jsx`)**
    - *Working:* Dynamic SSR view rendering `TeacherProfileView.jsx` (about, education, work history, preferred states, social links, resume/video URLs, `ContactReveal`).
    - *Bug:* If `id` is not a 24-hex ObjectId, falls back to `Teacher.find({}).lean()` full-collection memory scan (`[id]/page.jsx:20-21`); queries `ParentProfile.exists({ email })` and `StudentProfile.exists({ email })` instead of `{ userEmail }`.
11. **`/nonteacherspublic` (`src/app/nonteacherspublic/page.jsx`, `NonTeachersClient.jsx`) & `/nonteacherspublic/[id]`**
    - *Gaps:* Stale static prerender (`○`); `0` records in prod; detail page renders client-side via `GET /api/non-teachers/[id]`.
12. **`/coaching` (`src/app/coaching/page.jsx`, `CoachingClient.jsx`) & `/coaching/[id]` (`page.jsx`, `CoachingProfileView.jsx`)**
    - *Working:* Rich tabbed institute profile (`Overview`, `Courses`, `Fees`, `Faculty`, `Facilities`, `Results`, `Reviews`, `Contact`).
    - *Gaps/Bugs:* List page statically baked (`○`); `[id]/page.jsx:82-86` renders `coaching.email` even when `contact_visibility === 'hr_only'`; review summary doesn't update `Coaching.platform_rating`.
13. **`/coaching/register` & `/coaching/[id]/edit`** — Comprehensive multi-step institute onboarding/editing; authenticated & owner-checked API.
14. **`/schools` (`src/app/schools/page.jsx`, `SchoolsClient.jsx`) & `/schools/[id]` (`page.jsx`, `SchoolProfileView.jsx`)**
    - *Gaps:* List page statically baked (`○`); `[id]/page.jsx:17` has full-collection `School.find({}).lean()` fallback on short IDs; `SchoolProfileView` shows school contact & admissions info cleanly.
15. **`/schools/register` & `/schools/[id]/edit`** — Comprehensive school profile wizard & edit page.
16. **`/consultants` (`src/app/consultants/page.jsx`), `/consultants/[id]`, `/consultants/register`, `/consultants/[id]/edit`**
    - *Working:* Fetches `/api/consultants` dynamically, renders `ConsultantProfileView`; supports edit/delete permissions. Thin feature set (bio, fee, location, contact only).
17. **`/hometuition`, `/hometuition/[id]`, `/hometuition/new`, `/hometuition/[id]/edit`**
    - *Gap:* Functions solely as a student/parent tuition-need posting board; **no tutor listing or tutor discovery workflow exists**. Requirements expire automatically via MongoDB 30-day TTL index.
18. **`/parents`, `/parents/register`, `/parents/dashboard`, `/parents/[id]/edit`**
    - *Note:* `/parents` public page displays `HomeTuition?role=Parent` requirement cards (protecting `ParentProfile` PII behind `/api/parents` auth).
19. **`/students`, `/students/register`, `/students/dashboard`, `/students/[id]/edit`**
    - *Note:* `/students` public page displays `HomeTuition?role=Student` requirement cards; `StudentProfile` PII is restricted to owner/admin. `/students` took `5.47s` to settle in live Playwright audit.

### D. Recruitment, Community & Communication
20. **`/vacancies` (`src/app/vacancies/page.jsx`, `VacanciesClient.jsx`) & `/vacancies/[id]` & `/vacancies/[id]/edit`**
    - *Gaps:* Unauthenticated users and `user`/`parent`/`student` roles are gated out of `/vacancies` and `/vacancies/[id]` in the frontend UI (`unauthorized={true}`), while `GET /api/vacancies` and `GET /api/vacancies/[id]` are publicly readable APIs (causing mixed SEO/access expectations). `h1Count === 0` when gated.
    - `Vacancy` posting works for approved roles + verified coaching/school/consultant records, with auto-approval (`isApproved: true`) for `admin`, `hr`, `coaching`, `school`, `consultant`.
21. **`/discussion` (`src/app/discussion/page.jsx`, `DiscussionClient.jsx`), `/discussion/new`, `/discussion/[id]`**
    - *Bugs:* `Discussion.ts` schema `category` enum blocks most UI/role categories (`Parents`, `Student`, `Consultant`, `NEET/JEE`, `BOARD`, `NEET`, `JEE`, `PSC`, `SSC`, `BANKING`, `FOUNDATION`, `OTHER`); gated state has no `<h1>`; `role === 'user'` cannot read discussions at all.
22. **`/inbox` (`src/app/inbox/page.jsx`)**
    - *Working:* Protected by middleware (`/login` redirect). Displays inbox, reply modal, mark-read (`PATCH`), delete (`DELETE`). Polling-based unread counter; no sent-folder view or real-time updates.

### E. User Dashboard (`/dashboard`)
23. **`/dashboard` (`src/app/dashboard/page.js`, `error.js`)**
    - *Working:* Protected by middleware; resilient `10`-request `Promise.allSettled` loader with `10s` AbortController timeouts and retry banner; renders all owned stakeholder profiles (`Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `Parent`, `Student`), Home Tuition posts, My Job Posts, and My Applications.
    - *Critical Broken Link:* `dashboard/page.js:687` links "Applicants" button to ``/jobs/${job._id}/applicants`` which **returns 404** (the actual page only exists under `/admin/vacancies/[id]/applicants`).
    - *Gap:* Non-admin employers cannot view their job applicants without a dedicated non-admin `/vacancies/[id]/applicants` page.

### F. Admin Panel & Legacy Admin Routes (15 Pages)
24. **`/admin/login`** — NextAuth credential login screen for admins.
25. **`/admin` (`src/app/admin/page.jsx`)** — Admin dashboard displaying 6 live counts from `/api/admin/stats` + responsive mobile slide-out drawer (`Home Tuition` spelling corrected).
26. **`/admin/vacancies` & `/admin/vacancies/[id]/applicants`** — Bulk approve/unapprove/delete vacancies + view applicant Teacher profiles (note: misses Non-Teacher applicant profile hydration in `api/vacancies/[id]/applicants/route.ts:53-55`).
27. **`/admin/coaching`**, **`/admin/consultants`**, **`/admin/schools`**, **`/admin/parents`**, **`/admin/students`**, **`/admin/hometuition`**, **`/admin/messages`** — Admin CRUD/verification/moderation views. (`admin/schools` search input note in code comment: search does not filter server-side beyond pagination).
28. **`/teachersadmin`, `/teachersadmin/new`, `/teachersadmin/[id]`, `/teachersadmin/[id]/edit`** & **`/nonteachersadmin`, `/nonteachersadmin/new`, `/nonteachersadmin/[id]/edit`** — Admin directory management routes, with `/new` and `/[id]/edit` shared with self-service authenticated users via `src/middleware.ts`. Note `TeacherDetail.jsx:204` (`src/app/teachersadmin/[id]/page.jsx`) still has a dead `<Link href="/teacher">`.
