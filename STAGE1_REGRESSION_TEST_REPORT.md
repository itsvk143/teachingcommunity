# Stage 1 Regression Test Report

## 1. Test Suites Executed After Final Edit

| Test Suite | Command | Scope Covered | Result |
|---|---|---|---|
| **ESLint** | `npm run lint` | All `src/**` files | **PASS** (`0` errors, `0` warnings) |
| **TypeScript Typecheck** | `npx tsc --noEmit` | Full TypeScript & `allowJs` project | **PASS** (`0` errors) |
| **Next.js Production Build** | `npm run build` | All `67` App Router targets + `55.1 kB` Edge Middleware | **PASS** |
| **Baseline Security Unit/Static Tests** | `node --test tests/security.test.mjs tests/runtime-security.test.mjs` | Middleware, ReDoS regex escaping, HTML escaping, mass assignment, RBAC, fail-safe DB | **PASS** (`10/10`) |
| **Stage 1 Regression Suite** | `node --test tests/stage1-regression.test.mjs` | Privacy helpers/routes, `/vacancies/[id]/applicants`, `NonTeacher` hydration, `Discussion` categories & reply/vote guards, Coaching review fields, `userEmail` lookups, SEO, homepage stats, contact/library fixes | **PASS** (`5/5`) |
| **Isolated Staging DB + Playwright E2E** | `node --import .../register_loader.mjs .../stage1_staging_verify.mjs` | `20` live API + DB + Playwright browser workflows across `1440×900`, `1280×800`, `768×1024`, `390×844`, `360×800` against ephemeral `MongoMemoryServer` | **PASS** (`20/20`, `0` console/page/500 errors) |

## 2. Detailed Staging Scenario Coverage (`20/20 PASS`)
1. **Privacy:** Anonymous `/api/teachers` omits `email`, `phone`, `ctc`, `currentEmployeeCode`.
2. **Privacy:** Anonymous `/api/teachers/[id]` strips `hr_only` contacts, `resumeLink`, `ctc`, `currentEmployeeCode`, and masks DOB year (`15/05/XXXX`).
3. **Privacy:** Anonymous `/api/coaching/[id]` hides `hr_only` email/phone and converts Google Drive `/view` URL to direct `uc?export=view`.
4. **Privacy:** Anonymous `/api/hometuition` strips Parent & Student phone numbers and `userEmail`.
5. **Privacy:** Anonymous `GET /api/vacancies/[id]` rejects unapproved draft (`404`).
6. **Privacy:** Authorized HR accesses `hr_only` teacher contact details.
7. **Privacy:** Unapproved Coaching org denied `hr_only` teacher contact details.
8. **Privacy:** Student `HomeTuition` contact stays hidden even from HR/educators.
9. **Privacy:** Controlled `POST /api/hometuition/[id]/enquire` creates inbox message without exposing parent phone.
10. **Recruitment:** Job owner retrieves hydrated `Teaching` and `Non-Teaching` applicants (`200`).
11. **Recruitment:** Unrelated institute denied applicant list (`403`).
12. **Recruitment:** Invalid vacancy ObjectId returns `400`.
13. **Recruitment:** Employer UI `/vacancies/[id]/applicants` displays both Teacher & Non-Teacher applicants.
14. **Discussion:** Reconciled enum persists `NEET/JEE` & `Parents` threads (`201`); invalid category returns `400`; cross-role reply/vote returns `403`; permitted reply returns `201`.
15. **Coaching Reviews:** Reviews persist `platform_rating` (`4`) and `platform_reviews_count` (`2`); duplicate review blocked (`400`).
16. **Parent/Student Queries:** Multi-profile Teacher owning `ParentProfile` passes `/api/user/can-message` via `userEmail` lookup.
17. **SEO & Homepage Stats:** Homepage & `/api/stats/public` report live counts (`1` Teacher, `3` Institutes); `robots.txt` & `sitemap.xml` use `https://teachingcommunity.vercel.app`.
18. **E2E User Journeys:** Teacher dashboard loads profile, `contactVisibility` toggles cleanly via `PUT /api/teachers/[id]`, Parent creates tuition post (`201`), Teacher upvotes discussion (`200`).
19. **5-Viewport Responsive UI:** All 7 tested routes (`/`, `/teacherspublic`, `/coaching`, `/vacancies`, `/discussion`, `/contact`, `/library`) pass with `0` horizontal overflows, `0` broken images, `>=1` `<h1>`, and non-duplicated `<title>` across `1440px`, `1280px`, `768px`, `390px`, and `360px`.
20. **Contact Form Persistence:** Browser submission on `/contact` creates verified `ContactMessage` record via `POST /api/contact`.

## 3. Production Constraints & Non-Verified Items
- **No Production Writes:** No mutation tests were executed against `https://teachingcommunity.vercel.app/` or production MongoDB; live Gmail SMTP email dispatch (`EMAIL_USER`/`EMAIL_PASS`) during `POST /api/vacancies` remains **NOT VERIFIED** in staging without production SMTP credentials.
