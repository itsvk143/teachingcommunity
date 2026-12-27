# DASHBOARD LOADING PERFORMANCE AUDIT & REMEDIATION REPORT

**Target URL Investigated:** `https://teachingcommunity.vercel.app/dashboard`  
**Local Branch:** `feature/community-master-remediation` (`main` untouched at `75b6cf2`)  
**Production Deployment / DB Status:** ZERO production database changes, ZERO production index builds, ZERO deployments executed without approval.

---

## 1. Phase 1 & 2 — Root Cause Investigation

### Observed Live Production Bottlenecks (Read-Only Probe)
Measuring `https://teachingcommunity.vercel.app` (`bom1::iad1`) concurrently before remediation showed:
- Individual unauthenticated endpoint latencies during a concurrent burst reached **`1,778 ms`** (`/api/schools`), **`1,688 ms`** (`/api/teachers`), **`1,262 ms`** (`/api/coaching`), and **`898 ms`** (`/api/vacancies`), plus `~480–544 ms` on auth/protected endpoints.
- Direct read-only MongoDB Atlas M0 query timing from local runtime showed `dbConnect`: **`814 ms`**, `Vacancy.find`: **`676 ms`**, `HomeTuition.find`: **`666 ms`**, `Teacher.find (regex + countDocuments)`: **`411 ms`**, `School.find (regex + countDocuments)`: **`387 ms`**, `Application.find`: **`361 ms`**.

### Exact Root Causes Diagnosed
1. **10-Endpoint Full-Page Blocking Waterfall (`src/app/dashboard/page.js`):**
   - `Dashboard` fired 10 separate `/api/...` calls simultaneously (`/api/teachers`, `/api/non-teachers`, `/api/coaching`, `/api/schools`, `/api/parents`, `/api/students`, `/api/consultants`, `/api/hometuition`, `/api/vacancies`, `/api/applications`) plus `/api/user/sync-role`, **and blocked the entire page behind `"Loading your dashboard..."`** until ALL 10 promises resolved or hit the `10,000 ms` timeout.
2. **Auth / Privacy / DB Connection Multiplication (~35–40+ DB Queries Across ~13 Concurrent Serverless Invocations):**
   - Each of the 10 API calls (plus `/api/auth/session` and duplicate `/api/messages/unread` from `Header.tsx` + `MobileNav.jsx`) ran on separate Vercel `iad1` Lambdas, each executing `getServerSession` -> `callbacks.jwt()` (`User.findOne`), plus `getViewerAccess()` (`checkUserSuspension()` + `Coaching`/`School`/`Consultant.exists`) across 6 routes, plus `countDocuments()` and case-insensitive `RegExp` queries on `teachers`, `non-teachers`, `coaching`, and `schools`, plus `Vacancy.find(...).populate('postedBy')`.
   - Under Vercel cold starts + Atlas M0 connection/CPU caps, any single stalled route kept `"Loading your dashboard..."` pinned on screen for up to `10 seconds`.
3. **Duplicate Unread Badge Fetch (`Header.tsx` + `MobileNav.jsx`):**
   - Both components independently called `GET /api/messages/unread` on mount.
4. **Session Loading Spinner Trap on Slow Mobile Networks:**
   - While NextAuth `status === "loading"`, `/dashboard` displayed only `"Loading your dashboard..."` with no skeleton shell or recovery action if session hydration stalled.

---

## 2. Phase 3 — Remediations Implemented

### 2.1 Consolidated Authenticated Dashboard BFF (`src/app/api/dashboard/route.ts`)
- Added `GET /api/dashboard` supporting `?section=profiles` and `?section=activity` behind **1** `requireAuth({ checkSuspension: true })` check and **1** `dbConnect()` pool per request:
  - **`section=profiles`:** Queries exact normalized `email` / `userEmail` / `owner_user_id` fields via `.findOne(...).lean()` across profile collections concurrently (running case-insensitive legacy regex fallback **only** when exact matches find zero profiles), performs `upgradeUserRoleSafely()` inline when `role === 'user'`, eliminates all `countDocuments()` and repeated `getViewerAccess()` DB queries, and sanitizes every profile via `src/lib/privacy.ts`.
  - **`section=activity`:** Queries `HomeTuition`, `Vacancy`, and `Application` concurrently with `.sort({ createdAt: -1 }).limit(50).lean()`, skips redundant `Vacancy.populate('postedBy')` (using authenticated `user.name`), and projects only needed vacancy summary fields on `Application`.

### 2.2 Non-Blocking Progressive UI & Skeletons (`src/app/dashboard/page.js`)
- Removed the blocking `"Loading your dashboard..."` gate once `status === "authenticated"`: immediately renders the Welcome header and `Sign Out` button.
- Split fetching into two parallel independent requests (`8,000 ms` `AbortController` timeout each):
  - Critical `profilesLoading` (`section=profiles`) with `profiles-skeleton` and isolated `Retry Profiles` banner.
  - Secondary non-blocking `activityLoading` (`section=activity`) with `activity-skeleton` inside `My Tuitions`, `My Job Posts`, and `My Applications` cards (preventing premature `"No active..."` flashes and keeping profiles completely interactive if activity is slow or fails), plus isolated `Retry Activity` banner.
- Added responsive skeleton UI during `status === "loading"` with a `6,000 ms` slow-session alert offering `Reload` / `Sign In`.
- Stabilized `useEffect` dependencies on primitive `[status, userEmail, userId, retry*Tick]` values and added `flex-wrap` on `ProfileContextWrapper` for `360px` viewports.

### 2.3 Deduplicated Unread Count Fetch (`src/components/Header.tsx`, `src/components/MobileNav.jsx`)
- `Header` fetches `/api/messages/unread` once and passes `unreadCount` as a prop to `<MobileNav unreadCount={unreadCount} />`.

---

## 3. Phase 4 — Verification Results & Before/After Measurements

| Metric / Scenario | Before | After |
|---|---|---|
| **Browser `/api/*` requests on `/dashboard` load** | `12–13` concurrent calls (10 data + session + 2 unread) | **`4` calls** (`/api/auth/session`, `1x` `/api/messages/unread`, `section=profiles`, `section=activity`) |
| **Auth / Suspension DB lookups per load** | `16+` redundant `User`/org queries across 10 Lambdas | **`2` auth checks** (`1` per dashboard section) |
| **First-time empty user dashboard load (Staging Chrome)** | Full blocking spinner until all 10 settle | **`216 ms`** |
| **Returning teacher warm refresh (Staging Chrome)** | Full blocking spinner until all 10 settle | **`133 ms`** |
| **Slow secondary API (`3,500 ms` delay on `section=activity`)** | Blocked entire screen (`>= 3,500 ms` to `10,000 ms` on `"Loading your dashboard..."`) | **Profiles interactive in `154 ms`** (`activity-skeleton` shown independently until `3,977 ms`) |
| **Backend `500` on `section=activity` + Retry** | Profiles hidden until timeout/failure | Profiles render immediately; `Retry Activity` recovers section cleanly |
| **Expired / Suspended / Unauthenticated Access** | — | Redirects cleanly to `/login` (`401`/`403` enforced on `/api/dashboard`) |
| **Desktop (`1440x900`) & Mobile (`390x844`, `360x800`)** | `360px` button clipping noted previously | `0` horizontal overflow, clean button wrapping, `0` uncaught JS/page errors |

### Automated Checks Executed After Final Edit
- `npm run lint`: **PASS** (`✔ No ESLint warnings or errors`)
- `npx tsc --noEmit`: **PASS** (`exit 0`)
- `npm run build`: **PASS** (`68/68` routes compiled, `4.2s`)
- `node --test tests/security.test.mjs tests/runtime-security.test.mjs tests/stage1-regression.test.mjs tests/community-c1.test.mjs tests/community-c2.test.mjs tests/community-c3.test.mjs tests/dashboard-perf.test.mjs`: **PASS (`31/31`)**
- Playwright Staging Suite (`dashboard_perf_verify.mjs`): **PASS** (empty user, teacher progressive delay, warm refresh, `500` + Retry recovery, `390x844` & `360x800` viewports, unauthenticated + suspended redirects)

---

## 4. Files Added / Modified
- **Created:** `src/app/api/dashboard/route.ts`, `tests/dashboard-perf.test.mjs`, `DASHBOARD_PERFORMANCE_REMEDIATION_REPORT.md`
- **Modified:** `src/app/dashboard/page.js`, `src/components/Header.tsx`, `src/components/MobileNav.jsx`

---

## 5. Remaining Notes
- Live authenticated `https://teachingcommunity.vercel.app/dashboard` remains on commit `75b6cf2` until an authorized merge & Vercel deployment of these dashboard changes is approved; production Atlas M0 indexes and records were not modified.
- Cross-region latency between Vercel `iad1` (`us-east-1`) and Atlas M0 adds baseline RTT per request; consolidating from 13 calls down to 4 and decoupling non-blocking sections eliminates the multi-Lambda connection storm and eliminates full-page blocking.
