# DASHBOARD_LOADING_BUG_REPORT.md

**Project:** `teachingcommunity` (Next.js 15.5.9 App Router + MongoDB/Mongoose + NextAuth 4.24.11)  
**Classification:** **CONDITIONAL PASS** *(Root causes fixed and verified across 13/13 browser scenarios in isolated staging; authenticated reproduction on the live `vercel.app` production deployment was not possible because no production test credentials were available.)*

---

## 1. Root Cause

The infinite `Loading your dashboard...` state in `src/app/dashboard/page.js` was caused by a combination of five defects in the dashboard data-loading and session-handling pipeline:

1. **Unconditional `loading = true` trap when `session.user.email` is missing/falsy (`src/app/dashboard/page.js:59-61`):**
   - `loading` initialized to `true`, and `useEffect` only entered its fetch/finally block `if (session?.user?.email)`. If NextAuth returned an authenticated state lacking `email` (or a malformed/null session object), `setLoading(false)` was never called, leaving `status === "loading" || (status === "authenticated" && loading)` permanently `true`.
2. **Unbounded `Promise.all` over 10 API calls with zero timeouts (`src/app/dashboard/page.js:67-94`):**
   - All 10 dashboard `fetch()` requests ran inside a single `Promise.all` with no `AbortController` timeout and no `res.ok` checks. If any single serverless API call stalled (e.g., MongoDB cold-start or network hang), the entire dashboard waited indefinitely on `Loading your dashboard...`. If any single endpoint returned `500` or non-JSON (such as a `CastError` or gateway error), `.json()` threw and discarded all other 9 sections with no UI error or Retry option.
3. **Unencoded query parameters & `undefined` `ownerId` (`src/app/dashboard/page.js:69-78`):**
   - `email` was interpolated raw without `encodeURIComponent`, and `session.user.id` was interpolated even when `undefined` (`?ownerId=undefined`, `?postedBy=undefined`), which on pre-remediation code triggered a Mongoose `ObjectId` `CastError` (`500`) in `/api/consultants` and `/api/vacancies`.
4. **`useEffect(..., [session])` object-reference churn (`src/app/dashboard/page.js:140`):**
   - Depending on the mutable `session` object reference caused NextAuth's window-focus session refetch to re-trigger `setLoading(true)` and re-fire all 10 API calls whenever the user switched tabs, without aborting prior in-flight requests.
5. **Unindexed `$or` regex scan on every `getServerSession` call (`src/lib/auth.js:134-142`) & unvalidated `user.id` in `/api/applications`:**
   - Every dashboard API call invoking `getServerSession` triggered a `User.findOne({ $or: [{ email }, { email: RegExp }] })` query inside the `jwt` callback across 12+ concurrent requests, and `GET /api/applications` lacked an `isValidObjectId(user.id)` guard.

---

## 2. Exact Affected Files

- `src/app/dashboard/page.js` — Rewrote session/loading/fetch orchestration with `AbortController` 10s per-request timeouts, `Promise.allSettled` partial-failure isolation, primitive `useEffect` dependencies, URL encoding, safe JSON parsing, `useEffect` unauthenticated redirect, and non-blocking Retry / Sign-In / Role-Sync banners.
- `src/lib/auth.js` — Changed `User.findOne` in `authorize`, `signIn`, and `jwt` callbacks to query the indexed exact `{ email: normalizedEmail }` first, only falling back to case-insensitive regex if not found.
- `src/app/api/applications/route.ts` — Added `mongoose.isValidObjectId(user.id)` guard before querying `Application.find`.

---

## 3. Dashboard API Endpoints Traced (Phase 3)

Measured in headless Chrome against compiled `next start` + isolated staging MongoDB (`teachingcommunity_staging`):

| Endpoint | Purpose | Status | Response Time | Result |
|---|---|---|---|---|
| `/api/auth/session` | Hydrate client NextAuth session | `200` | `4 ms` | Valid JSON session |
| `/api/teachers?email=...` | Load Teacher profile | `200` | `5 ms` | `{ teachers, pagination }` |
| `/api/non-teachers?email=...` | Load Non-Teacher staff profile | `200` | `4 ms` | `{ staff, pagination }` |
| `/api/coaching?email=...&ownerId=...` | Load owned Coaching profile | `200` | `10 ms` | Array of Coaching docs |
| `/api/schools?email=...` | Load School profile | `200` | `12 ms` | `{ schools, pagination }` |
| `/api/parents?email=...` | Load Parent profile | `200` | `18 ms` | Profile doc or `null` |
| `/api/students?email=...` | Load Student profile | `200` | `21 ms` | Profile doc or `null` |
| `/api/consultants?ownerId=...` | Load owned Consultant profile | `200` | `13 ms` | Array of Consultant docs |
| `/api/hometuition?email=...` | Load posted Home Tuitions | `200` | `15 ms` | Array of HomeTuition docs |
| `/api/vacancies?postedBy=...` | Load posted Vacancies (incl. unapproved for owner) | `200` | `20 ms` | Array of Vacancy docs |
| `/api/applications` | Load user's Job Applications | `200` | `23 ms` | Array of populated Applications |
| `/api/messages/unread` (Header + MobileNav) | Unread inbox badge count | `200` | `13–28 ms` | `{ unread: number }` |

*(Note: Live unauthenticated check on `https://teachingcommunity.vercel.app/dashboard` returned `200` for `/dashboard` and client-redirected to `/login` in `1512 ms` with `0` console errors; live authenticated production testing was not performed because no production test credentials were available.)*

---

## 4. Browser Console Errors & Network Failures Found

- **Before Fix / Live Unauthenticated Production Probe:** `0` console errors; production still serves pre-remediation `main` (client-side redirect instead of Edge Middleware redirect).
- **After Fix (Staging Browser Verification):**
  - Uncaught `pageerror`s across all 13 scenarios: **`0`**.
  - Unexpected `5xx` network failures: **`0`**.
  - Simulated HTTP `500` on `/api/applications`: Isolated cleanly; remaining dashboard sections rendered and Retry recovered the applications card.
  - Simulated `12 s` stall on `/api/hometuition`: Timed out cleanly at `10,435 ms` via `AbortController`; remaining dashboard sections rendered with Retry banner.

---

## 5. Database Findings

- **`jwt` callback query:** Replaced `$or: [{ email }, { email: RegExp }]` with indexed `{ email: normalizedEmail }` primary lookup + legacy regex fallback so `User` lookups use the unique `email` index.
- **`Application.find`:** Guarded against non-ObjectId `user.id` values.
- **Collection scan note (out-of-scope / no prod index modification performed):** `Coaching`, `Consultant`, `School`, and `Vacancy` do not define indexes on `owner_user_id` / `postedBy`, and `GET /api/teachers?email=` uses a case-insensitive regex. No production database records or indexes were modified.

---

## 6. Before / After Loading Time

- **Before Fix (Broken Scenarios):** Infinite hang (`∞`) whenever any single fetch stalled, `session.user.email` was absent, or `Promise.all` blocked; also re-triggered full `Loading your dashboard...` on window focus.
- **After Fix (Measured in Headless Chrome on Staging):**
  - Empty normal user dashboard: **`636 ms`**
  - Teacher user dashboard (profile + application): **`626 ms`**
  - Window focus event: **0** redundant dashboard API calls triggered (`apis=13`, `afterFocus=13`).
  - Simulated hanging request (`12 s` delay): Resolved cleanly in **`10,435 ms`** with partial render + Retry banner.

---

## 7. Test Results

### Dashboard Browser & Scenario Verification (`verify_dashboard_fix.mjs`) — **13 / 13 PASS**
1. Normal user with empty data (`636 ms`): **PASS**
2. Teacher user with profile + application (`626 ms`, no focus loop): **PASS**
3. Partial API `500` on `/api/applications` + Retry recovery: **PASS**
4. Slow/hanging `/api/hometuition` (`12 s`) times out at `10,435 ms` without blocking dashboard: **PASS**
5. Session missing `email` stops spinner & displays error/Retry/Sign-In banner: **PASS**
6. Admin user loads `/dashboard` and retains `/admin` access: **PASS**
7. Unauthenticated `/dashboard` redirects to `/login`; Suspended user blocked from `/dashboard`: **PASS**
8. Responsive viewports (`360×800`, `390×844`, `768×1024`, `1440×900`): **PASS** (`0` horizontal overflow)
9. Uncaught `pageerror` count: **PASS** (`0`)

### Regression Suite — **ALL PASS**
- `npm run lint`: **PASS** (`exit 0`, 1 pre-existing warning in `src/app/api/discussions/route.ts:70`)
- `npx tsc --noEmit`: **PASS** (`exit 0`)
- `npm run build`: **PASS** (`exit 0`, `71/71` static pages, Edge Middleware `55.1 kB`)
- `node --test tests/security.test.mjs tests/runtime-security.test.mjs`: **PASS** (`10 / 10`)

---

## 8. Screenshots

Saved in conversation scratch directory:
- `scratch/screenshots/dashboard-normal-empty-1440.png`
- `scratch/screenshots/dashboard-teacher-1440x900.png`
- `scratch/screenshots/dashboard-teacher-360x800.png`

---

## 9. Remaining Issues

1. **Authenticated production check on `https://teachingcommunity.vercel.app/dashboard`:** Not executed because no production test credentials were available (current `vercel.app` deployment is still on pre-remediation `main` commit `9ac7d57`).
2. **Minor pre-existing UI clipping at `360px`:** In `ProfileContextWrapper` (`src/app/dashboard/page.js`), the header action buttons (`Inbox`, `Public View`, `Edit`) clip slightly on the right edge at `360px` width because the header row does not wrap (`flex-wrap`).
3. **Header + MobileNav duplicate unread fetch:** Both `Header.tsx` and `MobileNav.jsx` independently call `/api/messages/unread` on mount (minor, pre-existing).
