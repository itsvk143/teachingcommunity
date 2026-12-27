# Discussion Module — Master Remediation & Production Readiness Report

**Project:** TeachingCommunity (`teachingcommunity`)  
**Repository:** `/Users/laxmikumari/Desktop/web/teachingcommunity`  
**Branch / Base Commit:** `main` (`1dd6db9`)  
**Production URL:** `https://teachingcommunity.vercel.app/`  
**Scope:** Discussion Module, Admin Moderation, API Security, Pagination, Suspension Control, Accessibility, Search, Validation, and Architectural Hardening.

---

## A. Executive Summary

- **Initial Audit Findings Addressed:** 1 HIGH (orphaned admin discussion report API with no frontend moderation UI), 3 MEDIUM (thread edit clearing `repliesPagination` + full reply array transfer, `/discussion/new` allowing suspended users to compose before failing on submit, modal `lastTriggerRef` focus restoration failure + `window.confirm`/`window.alert` + reply-edit errors mixed into `voteError`), 1 LOW/UX (missing frontend length limits/counters, unauthenticated homepage `/discussion` dead-end links, duplicate-looking "Other" label check, and missing keyword search), plus 2 architectural concerns (in-memory rate limiting across Vercel serverless instances and `autoIndex: false` index availability in Atlas M0).
- **Issues Fixed:** All 5 functional/UX/security/accessibility findings resolved and verified in ESLint, TypeScript, production build (`next build`), automated unit/contract tests (`50/50`), and Playwright + `MongoMemoryServer` staging E2E.
- **Issues Remaining:** 2 architectural environment constraints documented rather than bypassed:
  1. No Redis / Upstash / Vercel KV integration exists in `.env` or `package.json`, and introducing paid infrastructure or unapproved production MongoDB TTL collections is prohibited without authorization; rate-limit eviction & HTTP `Retry-After` headers were added while per-instance memory boundaries remain documented.
  2. Read-only MongoDB inspection of production `discussions` confirmed `1` document and only the default `_id_` index (`autoIndex: false` preserved per M0 rules); production index creation awaits explicit database authorization.
- **Overall Remediation Status:** **CONDITIONAL PRODUCTION READY** (all application fixes and build/test/E2E checks passed locally; production Atlas index deployment and distributed KV rate limiting remain gated on explicit infrastructure authorization).

---

## B. Finding-by-Finding Status

| Finding | Original Severity | Final Status | Evidence |
|---|---|---|---|
| Missing moderation UI (`/admin/discussions`) | HIGH | **PASS** | Created `src/app/admin/discussions/page.jsx`, linked from `src/app/admin/page.jsx`, extended `src/app/api/admin/discussions/reports/route.ts` with `pending`/`reviewed`/`dismissed` status & summary metrics. Verified via Playwright E2E (`390px` & API auth/PII checks). |
| Reply pagination & thread edit preservation | MEDIUM | **PASS** | Updated `GET` & `PATCH /api/discussions/[id]` to use MongoDB `$slice` + `$size` projection, preserved `repliesPagination`, added `MAX_REPLIES_PER_THREAD = 500` guard (`409`), and updated `src/app/discussion/[id]/page.jsx` reply append/edit/delete page transitions. Verified via unit test & Playwright 60-reply thread test. |
| Suspension enforcement across discussion routes | MEDIUM | **PASS** | Converted `/discussion/new/page.jsx` to SSR checking `checkUserSuspension` before rendering `NewDiscussionClient.jsx`; updated `/discussion/page.jsx`, `DiscussionClient.jsx`, `[id]/page.jsx`, and API `403` `code: 'SUSPENDED'` handling with Return to Dashboard CTA. Verified in Playwright E2E. |
| Modal accessibility, focus restore & alert/confirm removal | MEDIUM | **PASS** | Assigned `lastTriggerRef.current` on Report, Suspend, and new Delete Confirmation modals; restored focus on Escape & Cancel/Close; replaced all `window.confirm`/`window.alert` calls with accessible dialogs/inline status banners; added dedicated `editReplyError` state. Verified in Playwright Escape focus assertions & grep hygiene check. |
| Form validation, gated homepage links, labels & keyword search | LOW | **PASS** | Added `src/lib/discussionLimits.ts` synced across UI & backend (`3-200`, `5-5000`, `1-3000`) with counters/disabled submit; gated Hero & Footer `/discussion` links via `canAccessDiscussion`; verified unique category display labels (`Other Academics`, `General Other`); added escaped `?q=` search. Verified via tests & Playwright. |
| Distributed rate limiting across serverless instances | Architectural | **CONDITIONAL PASS** | Added bounded pruning (`checkEndpointRateLimitWithMeta`) and HTTP `Retry-After` responses (`rateLimitExceededResponse`) across all discussion APIs. Zero Redis/KV present; per-instance memory constraint documented without introducing paid services or unapproved DB collections. |
| MongoDB indexes (`autoIndex: false` on Atlas M0) | Architectural | **CONDITIONAL PASS** | Inspected production `discussions` read-only (`count = 1`, `_id_` index only). Kept `autoIndex: false` untouched on production; documented index definitions and safe creation procedure below. |

---

## C. Files Modified & Created

### Created
- `src/app/admin/discussions/page.jsx` — Admin Discussion Moderation console (`/admin/discussions`) with summary cards, status/type filters, context modal, confirmation dialogs, pagination, and loading/error/empty states.
- `src/lib/discussionLimits.ts` — Client-safe canonical length, pagination, search, report, and rate-limit constants shared by client components and backend validators.
- `src/app/discussion/new/NewDiscussionClient.jsx` — Client composer separated from SSR suspension check, enforcing synced `minLength`/`maxLength` limits and character counters.
- `src/components/home/FooterDiscussionLink.jsx` — Client-side session-aware footer discussion link hidden from unauthenticated/unregistered (`role === 'user'`) visitors.
- `tests/discussion-master-remediation.test.mjs` — Automated contract and unit tests covering Phases 1–6.

### Modified
- `src/model/Discussion.ts` — Added `DISCUSSION_REPORT_STATUSES`, `DiscussionReportStatus`, `MAX_REPLIES_PER_THREAD = 500`, and optional backward-compatible `status` & `moderatedAt` fields on `ReportSchema` (`autoIndex: false` preserved).
- `src/app/api/admin/discussions/reports/route.ts` — Added `summary` counts, `status`/`targetType` filtering, `action: 'review' | 'dismiss'` status transitions while stripping `reporterId`, `authorEmail`, and `authorId`.
- `src/app/admin/page.jsx` — Added **Discussion Moderation** link in admin sidebar and dashboard quick actions.
- `src/lib/discussionPrivacy.ts` — Re-exported `DISCUSSION_LIMITS` from `discussionLimits.ts`, added `rateLimitExceededResponse` (`Retry-After`), and updated `serializeDiscussionDetail` to support MongoDB pre-sliced `$slice` documents.
- `src/lib/privacy.ts` — Added `checkEndpointRateLimitWithMeta` with automatic stale-entry pruning (`>= 250` keys) while keeping `checkEndpointRateLimit` backward-compatible.
- `src/app/api/discussions/route.ts` — Added escaped keyword search (`?q=`), `code: 'SUSPENDED'` on `403`, and `Retry-After` `429` headers.
- `src/app/api/discussions/[id]/route.ts` — Switched `GET` to MongoDB `$slice` + `$size` aggregation, updated `PATCH` to preserve `replyPage`/`replyLimit` pagination, and added `Retry-After` / `SUSPENDED` payloads.
- `src/app/api/discussions/[id]/reply/route.ts` — Added atomic `MAX_REPLIES_PER_THREAD` (`500`) array growth guard (`409 Conflict`), `SUSPENDED` code, and `Retry-After` `429` headers.
- `src/app/api/discussions/[id]/vote/route.ts`, `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`, `src/app/api/discussions/[id]/report/route.ts` — Added `Retry-After` headers on `429` responses.
- `src/app/discussion/page.jsx` & `src/app/discussion/DiscussionClient.jsx` — Explicit `accessState="suspended"` notice with Return to Dashboard CTA and keyword search form + pagination reset.
- `src/app/discussion/new/page.jsx` — Converted to Server Component enforcing `checkUserSuspension` before mounting `NewDiscussionClient`.
- `src/app/discussion/[id]/page.jsx` — Preserved `repliesPagination` on edit/reply/delete, restored focus via `lastTriggerRef`, replaced `confirm`/`alert` with dialogs/inline status, isolated `editReplyError`, synced character limits, and added Return to Dashboard suspension UI.
- `src/components/home/HeroSection.tsx` & `src/app/page.tsx` — Gated homepage Hero & Footer `/discussion` links behind authenticated non-`'user'` profiles.

*(Unrelated pre-existing uncommitted files for the Teacher Resume Auto-Fill feature remain untouched in the workspace.)*

---

## D. Testing Evidence

| Check / Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | **PASS** | `No ESLint warnings or errors` |
| TypeScript | `npx tsc --noEmit` | **PASS** | Exit code `0` |
| Production Build | `npm run build` | **PASS** | `6.3s` compile, `68/68` routes built (`/admin/discussions` included) |
| Unit & Regression Tests | `node --test tests/*.test.mjs` | **PASS** | **50/50 passed** (`0` failed, `0` skipped; includes `community-c1`..`c4` & `discussion-master-remediation`) |
| Playwright + `MongoMemoryServer` E2E | `node ".../discussion_remediation_verify.mjs"` | **ALL PASSED** | Verified `/admin/discussions` workflow & `390px` layout, zero `reporterId` leak, 60-reply `$slice` pagination & edit preservation, reply page jump, modal Escape focus restore, `/discussion/new` SSR suspension block, search + min/max validation, homepage link gating, `0` console errors, `0` page errors |

---

## E. Security Verification

- **Authentication & Authorization:** All discussion APIs require NextAuth JWT (`401`), non-`'user'` profile (`403`), author-only edit (`403`), author-or-admin delete (`403`), and strict `requireAdmin()` on `/api/admin/discussions/reports` (`403` confirmed for non-admin teacher in staging E2E).
- **Privacy:** Verified `authorEmail`, `authorId`, `upvotes[]`, `downvotes[]`, and `reporterId` never appear in public, list, detail, search, or admin report payloads.
- **Suspension Enforcement:** Checked both in SSR (`/discussion`, `/discussion/new`), client detail (`403` `SUSPENDED`), NextAuth `session` callback (`token.suspended` invalidation), and API mutation/read handlers.

---

## F. Database Changes

- **Schema Modifications (Code Only):** Added optional `status` (`'pending' | 'reviewed' | 'dismissed'`, default `'pending'`) and `moderatedAt` (`Date | null`) to `ReportSchema` in `src/model/Discussion.ts`, plus `MAX_REPLIES_PER_THREAD = 500`. Existing documents without `status` read safely as `'pending'`.
- **Database Operations Executed Against Production:** **Read-only inspection only** (`countDocuments()` = `1`, `indexes()` = `[{ v: 2, key: { _id: 1 }, name: '_id_' }]`). Zero writes, zero deletions, and zero index changes occurred in production.
- **Atlas M0 Index Plan (Pending Explicit Authorization):**
  - Declared in `DiscussionSchema` (`autoIndex: false`):
    1. `{ category: 1, createdAt: -1, _id: -1 }` — optimizes category-filtered paginated listing.
    2. `{ createdAt: -1, _id: -1 }` — optimizes unfiltered `"All"` and admin listing sorts.
  - Safe deployment procedure (run in Atlas Shell/Compass only after approval):
    ```js
    db.discussions.createIndex({ category: 1, createdAt: -1, _id: -1 }, { background: true });
    db.discussions.createIndex({ createdAt: -1, _id: -1 }, { background: true });
    ```
  - **Rollback Procedure:** `db.discussions.dropIndex("category_1_createdAt_-1__id_-1")` / `db.discussions.dropIndex("createdAt_-1__id_-1")`, or `git revert` on application commits (schema fields are purely optional).

---

## G. Remaining Risks

1. **Serverless Per-Instance Rate Limiting:** Because no Redis/Upstash KV instance is configured, rate-limit counters reset on cold starts and are isolated per warm Vercel Lambda instance. High-volume abuse across concurrent instances requires provisioning Upstash Redis (or an approved MongoDB TTL `RateLimit` collection).
2. **Unindexed Atlas `discussions` Queries at Scale:** Currently `discussions` has `1` document so collection scans are negligible, but once thread volume grows, `GET /api/discussions` and keyword regex search will require the approved `{ category: 1, createdAt: -1, _id: -1 }` and `{ createdAt: -1, _id: -1 }` indexes.
3. **500-Reply Cap Boundary:** Threads reaching 500 embedded replies return HTTP `409` safely instead of risking MongoDB's 16MB document ceiling; future scaling beyond 500 replies per thread will require an explicitly approved `DiscussionReply` collection migration.

---

## H. Final Production Recommendation

**CONDITIONAL PRODUCTION READY**

All application-level security, moderation UI, pagination, suspension enforcement, accessibility, validation, search, lint, TypeScript, production build, automated unit tests (`50/50`), and Playwright staging E2E checks have passed. Production deployment should proceed only after confirming release commit hygiene (separating Teacher Resume Auto-Fill changes if needed) and scheduling the approved Atlas M0 index creation once discussion traffic grows.
