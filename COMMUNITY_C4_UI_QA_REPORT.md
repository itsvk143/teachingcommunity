# COMMUNITY STAGE C4 — REVIEW MODULES, UI POLISH, ACCESSIBILITY & INTEGRATED QA REPORT

**Repository:** `/Users/laxmikumari/Desktop/web/teachingcommunity`  
**Branch:** `feature/community-master-remediation`  
**Protected Baseline (`main`):** `75b6cf224d83c97c53331796aea799a67abb76b4` (`75b6cf2`)  
**Status:** **PASS — STAGE C4 COMPLETE (AWAITING DEPLOYMENT/MERGE AUTHORIZATION)**

---

## 1. Executive Summary

Stage C4 audited, remediated, and integrated-tested the Coaching and School review modules, `ReviewSection` UI/accessibility, profile detail permission wiring, and Community modal/inbox keyboard accessibility without altering `main`, modifying production MongoDB data, or adding MongoDB Atlas M0 indexes or collections.

All previously identified C4 audit defects (`F15`, `F16`, `F17`) plus **four additional verified defects** discovered during deep audit and staging browser QA were resolved:
1. School `SchoolProfileView` previously hardcoded `canReply={true}` for all visitors, exposing `"Reply to this review"` and `"Delete"` UI controls to anonymous and non-owner users.
2. Newly inserted `platform_reviews` subdocuments initialized Mongoose's `reply.createdAt` default (`{ createdAt }`) with no `text`, causing `ReviewSection` to render an empty `"Institute Response"` box instead of `"Reply to this review"`.
3. `POST /api/coaching/[id]/review` and `POST /api/schools/[id]/review` omitted the generated subdocument `_id`, preventing immediate post-submit Edit/Delete actions without a page refresh, and lacked atomic duplicate guards.
4. `CoachingProfileView` read `coaching.reviews || []` instead of `coaching.reviews || coaching.platform_reviews || []`, hiding sanitized reviews when rendered via dashboard profile objects.

---

## 2. Findings & Severity

| ID | Severity | Module | Verified Finding | Disposition |
|---|---|---|---|---|
| **F15** | **HIGH** | `coaching/[id]/review`, `schools/[id]/review` | Raw `(error as Error).message` returned on HTTP `500`; no endpoint rate limiting | **FIXED** via `src/lib/reviewService.ts` (`429` limits + safe 500s) |
| **F16a** | **HIGH** | `schools/[id]/review` | `PATCH` lacked `rating` (`1..5`) and non-empty `comment` validation and omitted `platform_reviews_count` recalculation | **FIXED** via shared `validateReviewInput` + `computeReviewStats` |
| **F16b** | **HIGH** | `schools/[id]/review` | `DELETE` blindly ran `$inc: { platform_reviews_count: -1 }` even on missing `reviewId` | **FIXED** (atomic `$pull` only after subdoc check + exact count sync) |
| **F16c** | **MEDIUM** | `coaching/[id]/review`, `schools/[id]/review` | `DELETE` lacked `checkUserSuspension`; owner check used case-sensitive `===`; `PATCH`/`DELETE` lacked `isValidObjectId` on `reviewId` & `user.id`; empty `replyText` (`"   "`) accepted; no reply edit/delete support; authors could not delete own reviews | **FIXED** (`requireAuth({ checkSuspension: true })`, `isOwnerOrAdmin`, `validateReplyInput`, `deleteReply`, author deletion preserved alongside owner/admin) |
| **F16d** | **HIGH (New)** | `SchoolProfileView.jsx`, `schools/[id]/page.jsx` | `SchoolProfileView` hardcoded `canReply={true}` and always showed `"Edit Profile"` for all visitors | **FIXED** (`canEdit` computed server-side via `viewer.isAdmin \|\| isRecordOwner(...)` and passed cleanly) |
| **F16e** | **MEDIUM (New)** | `ReviewSection.jsx`, `privacy.ts`, `Coaching.ts`/`School.ts` runtime | Mongoose `reply: { createdAt: default Date.now }` emitted empty `{ createdAt }` on new reviews, making `if (review.reply)` falsely render empty `"Institute Response"` boxes | **FIXED** (`review.reply?.text` check + `sanitizeReviewsList` stripping empty `reply`) |
| **F16f** | **MEDIUM (New)** | `reviewService.ts` (`POST`) | Returning unsaved local object omitted subdocument `_id` and allowed race duplicates under concurrent `POST` | **FIXED** (`findOneAndUpdate` `$ne: userObjectId` + returns persisted subdoc with `_id`) |
| **F16g** | **LOW (New)** | `CoachingProfileView.jsx` | Read `coaching.reviews \|\| []`, missing canonical `platform_reviews` | **FIXED** (`coaching.reviews \|\| coaching.platform_reviews \|\| []`) |
| **F17** | **MEDIUM** | `ReviewSection.jsx`, `ClientReviewSection.jsx` | `"Button Posting..."` typo; React `key={idx}`; native `alert()`/`confirm()`; missing ARIA `tablist`/`radiogroup`/button labels; low-contrast `text-gray-400`; no reply edit/delete controls | **FIXED** in `ReviewSection.jsx` & `ClientReviewSection.jsx` |
| **C4-A11Y** | **MEDIUM (New)** | `discussion/[id]/page.jsx`, `inbox/page.jsx` | Modals lacked `role="dialog"`, `aria-modal="true"`, `Escape` close & initial focus; `/inbox` used clickable `<li onClick>` inaccessible to keyboard users | **FIXED** (`<button type="button">` rows, `role="dialog"`, `Escape` + focus refs, inline delete confirmation) |

---

## 3. Files Created & Modified in Stage C4

- **Created:**
  - `src/lib/reviewService.ts` — Centralized Coaching/School review validation, concurrency-safe duplicate checks, `platform_rating` & `platform_reviews_count` recalculation, reply create/edit/delete, author/owner/admin authorization, suspension checks, and rate limiting.
  - `tests/community-c4.test.mjs` — Automated C4 API & UI/accessibility contract regression tests.
  - `COMMUNITY_C4_UI_QA_REPORT.md` — This final Stage C4 verification report.
- **Modified:**
  - `src/app/api/coaching/[id]/review/route.ts`
  - `src/app/api/schools/[id]/review/route.ts`
  - `src/lib/privacy.ts` (stripped empty Mongoose default `reply` objects without `text` in `sanitizeReviewsList`)
  - `src/components/ReviewSection.jsx`
  - `src/components/ClientReviewSection.jsx`
  - `src/components/SchoolProfileView.jsx`
  - `src/components/CoachingProfileView.jsx`
  - `src/app/schools/[id]/page.jsx`
  - `src/app/coaching/[id]/page.jsx`
  - `src/app/dashboard/page.js` (passed `canEdit={true}` to owner's `SchoolProfileView`)
  - `src/app/discussion/[id]/page.jsx` (accessible modal semantics, `Escape` closing, initial focus)
  - `src/app/inbox/page.jsx` (keyboard-accessible `<button>` message rows, accessible reply dialog, inline delete confirmation)

---

## 4. Fixes Implemented & Business-Rule Notes

- **Rating calculation preserved:** `computeReviewStats` preserves `(sum of ratings) / reviewCount` (or `0` when empty) and always writes both `platform_rating` and `platform_reviews_count` atomically after mutations.
- **Deletion authorization clarification:** Previously, review `DELETE` only permitted Institute/School Owner or Admin. Stage C4 preserves Owner and Admin moderation permissions and also allows the **review author** to delete their own review (matching author `PATCH` edit permission and preventing orphaned unwanted reviews by users). Random non-owners/non-authors continue receiving HTTP `403`.
- **Limits:** `comment` and `replyText` require trimmed non-empty strings bounded to `2000` characters, and ratings require integer values `1..5`.

---

## 5. Lint, TypeCheck & Build Results

All run cleanly after the final code edit:
- `npm run lint`: **PASS** (`✔ No ESLint warnings or errors`)
- `npx tsc --noEmit`: **PASS** (exit code `0`)
- `npm run build`: **PASS** (`4.2s`, `68/68` routes compiled cleanly)

---

## 6. Unit & Regression Test Results (`node --test`)

Command:
`node --test tests/security.test.mjs tests/runtime-security.test.mjs tests/stage1-regression.test.mjs tests/community-c1.test.mjs tests/community-c2.test.mjs tests/community-c3.test.mjs tests/community-c4.test.mjs tests/dashboard-perf.test.mjs`

- **Result:** **`35/35` PASS** (`0` failed, `0` skipped, `0` cancelled) across all 8 test suites (Stage 1 security + runtime + regressions, Community C1, C2, C3, C4, and Dashboard performance).

---

## 7. API & SSR Staging Verification

Executed in isolated `MongoMemoryServer` + production `next start` harnesses against the final build:
- **`community_c4_verify.mjs` (`C4_INTEGRATED_QA_PASS`):**
  - Coaching & School `POST` / `PATCH` / `DELETE` checks: `400` malformed entity/review IDs, `401` unauthenticated, `401`/`403` suspended accounts, `400` invalid ratings (`0`, `6`, `3.5`) / blank / oversized comments, atomic duplicate protection on concurrent `POST` (`[200, 400]`), mixed-case padded owner JWT email normalization, `400` empty `replyText`, full reply add/edit/delete lifecycle, author `PATCH` edit validation (`rating: 99`, blank `comment` -> `400`), non-author `403`, missing `reviewId` `404` without decrementing `platform_reviews_count`, author & admin `DELETE` recalculating `platform_rating` & `platform_reviews_count`, and `429` rate limit enforcement.
  - SSR privacy & permissions: anonymous `/coaching/[id]` omits `hr_only` email, phone, and legacy `ownerName`; non-owner `/schools/[id]` omits `Edit Profile`; owner `/schools/[id]` renders `Edit Profile`; `/sitemap.xml` excludes `/discussion`.
- **`community_c2_verify.mjs` (`C2_STAGING_VERIFICATION: ALL PASSED`):** Discussion pagination, atomic vote transitions, author edit/delete, bounded reports, and admin report moderation verified cleanly.
- **`community_c3_verify.mjs` (`C3_STAGING_VERIFICATION: ALL PASSED`):** Shared academic categories (`NEET`, `JEE`, `BOARD`, etc.), Approach B SEO, `401`/`403`/`404` thread error states, case-normalized messaging, and desktop/mobile navigation verified cleanly.
- **`dashboard_perf_verify.mjs` (`DASHBOARD_PERF_VERIFICATION: ALL PASSED`):** Empty user (`220 ms`), progressive profiles ready (`148 ms`), warm refresh (`86 ms`), `500` + retry recovery, and mobile viewports verified cleanly.
*(Note: running legacy standalone `community_c1_verify.mjs` failed at line 182 solely because it expects C1's pre-pagination array response rather than C2's paginated `{ data, pagination }` envelope; all C1 privacy assertions are covered inside `tests/community-c1.test.mjs`, `community_c2_verify.mjs`, and `community_c4_verify.mjs`.)*

---

## 8. Desktop, Tablet & Mobile Browser QA (Playwright + Headless Chrome)

Verified in `community_c4_verify.mjs`:
- **Desktop `1440×900` (`/coaching/[id]`):** Student posts a 4-star review via `role="radio"` accessible stars, verifies `"Button Posting..."` never appears, sees `"Review posted successfully."` status banner, immediately clicks `"Edit your review"` without reloading (`POST` returned `_id`), updates to 5 stars, verifies `0` horizontal overflow.
- **Mobile `390×844` (`/schools/[id]`):** Non-owner opens `Reviews` tab, posts a review, confirms `0` `"Reply to this review"` buttons are rendered (`canReply=false` fixed), verifies `0` horizontal overflow.
- **Mobile `360×800` (`/schools/[id]`, `/discussion/[id]`, `/inbox`, `/library`):** School owner (with mixed-case JWT email) opens `Reviews` tab, replies, edits reply, deletes reply via inline `"Confirm"` button (no native `alert`/`confirm`), verifies `"Response deleted successfully."` and `0` horizontal overflow across all four routes.
- **Tablet `768×1024` (`/discussion/[id]`, `/inbox`, `/library`):** Keyboard navigation (`Tab`/`Enter` on `<button>` message row in `/inbox`), `role="dialog"` + `aria-modal="true"` opening and `Escape` dismissal on both Report and Inbox Reply modals, `0` horizontal overflow.
- **Console / Runtime Errors:** **`0` console errors**, **`0` uncaught page errors**.

---

## 9. MongoDB Atlas M0 Impact

- **Collections added:** `0`
- **Production indexes created/modified:** `0`
- **Schema changes:** `0` (reused existing `CoachingSchema` and `SchoolSchema` fields; no unbounded `$lookup` or aggregation added; all operations stay bounded per document).

---

## 10. Remaining Defects & Risks

1. **In-memory rate limiting across Serverless Lambdas:** `checkEndpointRateLimit` in `src/lib/privacy.ts` uses per-instance in-memory state; under multi-instance Vercel horizontal scaling, per-route rate limits apply per warm instance (pre-existing architecture; Redis/Upstash would be needed only for global cross-instance enforcement).
2. **Legacy `key={idx}` occurrences outside Community modules:** Non-community files (e.g. `TeacherProfileView.jsx`, `VacanciesClient.jsx`) still have pre-existing `key={idx}` lists outside C4 scope and were intentionally left untouched per strict remediation boundaries.
3. **Production deployment gap:** Live `https://teachingcommunity.vercel.app` still serves Stage 1 commit `75b6cf2` until an authorized merge and deployment occur.

---

## 11. Git Branch & Working-Tree Status

- Active branch: `feature/community-master-remediation`
- Local & remote `main`: preserved untouched at `75b6cf2` (`fix: complete Stage 1 security, privacy and platform remediation`)
- Backup branches preserved (`backup/pre-remediation`, `verify/staging-checkpoint`)
- No commits, merges, force-pushes, or deployments performed in Stage C4.

---

## 12. Production Change Confirmation

- Confirmed **zero** writes, migrations, schema edits, collection changes, or index creations executed against production MongoDB Atlas M0.
- Confirmed **zero** pushes, merges to `main`, environment mutations, or Vercel deployments performed.
