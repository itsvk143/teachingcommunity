# COMMUNITY REMEDIATION — STAGE C2 RELIABILITY & M0 DATABASE REPORT

**Branch:** `feature/community-master-remediation` (from `main` at `75b6cf224d83c97c53331796aea799a67abb76b4`)  
**Scope:** Stage C2 ONLY — Pagination, Atlas M0 Index `explain()` Evaluation, Atomic Voting, Optimistic UI Rollback, Author Edit/Delete, and Minimal Bounded Reporting.  
**Production Database & Deployment Status:** ZERO production database writes, ZERO production index creations, ZERO migrations, ZERO merges/pushes/deployments occurred.

---

## 1. Remediations Implemented

### 1.1 Bounded Pagination & Deterministic Sorting
- **`GET /api/discussions` (`src/app/api/discussions/route.ts`) & SSR (`src/app/discussion/page.jsx`):**
  - Enforced server-side pagination via `parseBoundedPagination()` (default `20`, strict maximum `50`, clamping invalid/negative/excess values safely).
  - Deterministic tie-broken sort `.sort({ createdAt: -1, _id: -1 })` prevents cross-page duplicates/skips when documents share identical timestamps.
  - Lightweight projection (`title content category authorId authorName authorRole upvotes downvotes isEdited editedAt createdAt updatedAt replies._id`) avoids fetching reply bodies or `reports` during feed queries and avoids unnecessary aggregation/`$lookup` pipelines on M0.
  - Returns `{ success: true, data, discussions, pagination: { page, limit, total, totalPages, hasNextPage, hasPreviousPage } }`.
- **`GET /api/discussions/[id]` (`src/app/api/discussions/[id]/route.ts`):**
  - Added bounded reply pagination (`replyPage`, `replyLimit` default/max `50`) and strips `reports` / `replies.reports` via `.select('-reports -replies.reports')`.
- **UI (`src/app/discussion/DiscussionClient.jsx` & `[id]/page.jsx`):**
  - Added pagination controls (`Previous` / `Next`) for both forum threads and replies, plus visible error/retry alert banner in `DiscussionClient.jsx`.

### 1.2 Concurrency-Safe Atomic Voting & Optimistic UI Rollback
- **Backend (`src/app/api/discussions/[id]/vote/route.ts` & `.../reply/[replyId]/vote/route.ts`):**
  - Eliminated read-modify-save (`discussion.save()`).
  - Uses conditional atomic `findOneAndUpdate` with `$pull` (toggle off if already voted) and `$addToSet` + `$pull` (mutual exclusion between `upvotes` and `downvotes`) scoped by role-allowed categories and `$elemMatch` for nested reply updates.
- **Frontend (`src/app/discussion/[id]/page.jsx`):**
  - Locks pending requests (`pendingVotes`) per target (`main` / `replyId`) to prevent duplicate simultaneous clicks.
  - Captures `{ upvoteCount, downvoteCount, userVote }` snapshot before optimistic update; reconciles with server payload on success and restores exact snapshot + renders accessible `[role="alert"]` error banner on any non-OK status (`401`/`403`/`404`/`429`/`500`), malformed response, or network failure.

### 1.3 Author Edit & Delete Enforcement
- **`src/model/Discussion.ts`:** Added additive optional `isEdited` (`Boolean`) and `editedAt` (`Date`) fields on `DiscussionSchema` and `ReplySchema`.
- **Endpoints:**
  - `PATCH /api/discussions/[id]`: Server-verified thread owner check (`String(existing.authorId) === String(sessionUser.id)`), ignores client `authorId`, checks suspension & rate limit, validates length bounds, preserves `createdAt`, sets `isEdited: true` & `editedAt`.
  - `DELETE /api/discussions/[id]`: Authorized for thread author OR `admin` (preserving suspension & ID validation).
  - `PATCH /api/discussions/[id]/reply/[replyId]`: Atomic positional update (`replies: { $elemMatch: { _id: replyId, authorId: sessionUser.id } }`) preserving reply `createdAt` & setting `isEdited` / `editedAt`.
  - `DELETE /api/discussions/[id]/reply/[replyId]`: Authorized for reply author OR `admin` (`sessionUser.role !== 'admin' && !isReplyAuthor` preserving Stage 1 static security checks).
- **UI (`src/app/discussion/[id]/page.jsx`):** Added inline edit forms, `(edited)` badges, and delete actions gated by server `permissions.canEdit` / `permissions.canDelete`.

### 1.4 Minimal Bounded Reporting & Admin Moderation
- **M0 Design Justification:** Extended `DiscussionSchema` and `ReplySchema` with a strictly bounded optional `reports` array (`MAX_REPORTS_PER_TARGET = 25`, `details` max `300` chars, worst-case overhead `< ~10 KB` per reported item — avoiding creating a 16th collection on M0).
- **`POST /api/discussions/[id]/report` (`src/app/api/discussions/[id]/report/route.ts`):**
  - Supports reporting thread or `replyId`, rejects self-reporting (`400`), prevents duplicate reporting atomically (`'reports.reporterId': { $ne: userId }` -> `409`), enforces `25`-report cap (`'reports.24': { $exists: false }`), enforces `10 req / 60s` rate limit (`429`), and never leaks reporter IDs.
- **`GET` / `PATCH /api/admin/discussions/reports` (`src/app/api/admin/discussions/reports/route.ts`):**
  - Strictly `requireAdmin()` (`401`/`403`), bounded pagination (`max 50`), strips `reporterId` from response DTO, allows dismissing resolved flags cleanly.
- **UI:** Added `Report` button and accessible modal in `src/app/discussion/[id]/page.jsx` when `permissions.canReport` is true.

---

## 2. MongoDB Atlas M0 Index & `explain('executionStats')` Assessment

**Production Safety Control:** `DiscussionSchema` sets `{ timestamps: true, autoIndex: false }` so Mongoose will **NEVER** auto-build indexes on Atlas M0 in production.

### Staging `explain()` Evidence (`400` seeded docs across `8` categories, limit `20`, sort `{ createdAt: -1, _id: -1 }`)

| Index Configuration | `category: 'General'` Plan (`keys`/`docs`) | `category: { $in: [...] }` Plan (`keys`/`docs`) | Admin `{}` Plan (`keys`/`docs`) | Total Index Size (400 docs) |
|---|---|---|---|---|
| **Baseline (`_id_` only)** | `SORT -> COLLSCAN` (`0` / `400`) | `SORT -> COLLSCAN` (`0` / `400`) | `SORT -> COLLSCAN` (`0` / `400`) | `4,096 B` (`4 KB`) |
| **`{ category: 1, createdAt: -1, _id: -1 }` only** | `LIMIT -> FETCH -> IXSCAN` (`20` / `20`) | `SORT_MERGE` x4 `IXSCAN` (`23` / `20`) | `SORT -> COLLSCAN` (`0` / `400`) | `32,768 B` (`+28 KB`) |
| **`{ createdAt: -1, _id: -1 }` only** | `LIMIT -> FETCH -> IXSCAN` (`188` / `188`) | `LIMIT -> FETCH -> IXSCAN` (`44` / `44`) | `LIMIT -> FETCH -> IXSCAN` (`20` / `20`) | `32,768 B` (`+28 KB`) |
| **Both indexes** | `LIMIT -> FETCH -> IXSCAN` (`20` / `20`) | `SORT_MERGE` x4 `IXSCAN` (`23` / `20`) | `LIMIT -> FETCH -> IXSCAN` (`20` / `20`) | `61,440 B` (`+56 KB`) |

### M0 Verdict & Overhead Impact
- **Current Production State (`discussions` has `1` document):** **Do NOT create either index on production yet.** At 1–50 documents, M0 storage conservation outweighs index scan speed.
- **Future Scaling Recommendation:** When `discussions` grows past ~`200–500` threads, add **`{ createdAt: -1, _id: -1 }` alone first** (`~28 KB` per 400 docs), as it eliminates blocking in-memory `SORT` across *all three* query patterns (including admin unfiltered queries) with minimal write overhead (`~1` extra index entry per post). Add `{ category: 1, createdAt: -1, _id: -1 }` only if single-category filter latency warrants it.
- **Rollback:** `db.discussions.dropIndex(...)` reverses index additions without altering any document.

---

## 3. Files Added / Modified in C2

- **Created:**
  - `src/app/api/discussions/[id]/report/route.ts`
  - `src/app/api/admin/discussions/reports/route.ts`
  - `tests/community-c2.test.mjs`
  - `COMMUNITY_C2_RELIABILITY_REMEDIATION_REPORT.md`
- **Modified:**
  - `src/model/Discussion.ts`
  - `src/lib/discussionPrivacy.ts`
  - `src/app/api/discussions/route.ts`
  - `src/app/api/discussions/[id]/route.ts`
  - `src/app/api/discussions/[id]/reply/[replyId]/route.ts`
  - `src/app/api/discussions/[id]/vote/route.ts`
  - `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`
  - `src/app/discussion/page.jsx`
  - `src/app/discussion/DiscussionClient.jsx`
  - `src/app/discussion/[id]/page.jsx`
  - `tests/community-c1.test.mjs` (added `createRequire` & `@/model/Discussion` mock)

---

## 4. Verification Results

| Check | Status | Details |
|---|---|---|
| `npm run lint` | **PASS** | `✔ No ESLint warnings or errors` |
| `npx tsc --noEmit` | **PASS** | Exit code `0` |
| `npm run build` | **PASS** | `68/68` routes compiled cleanly (verified before test-only `community-c1.test.mjs` fix; no `src/` edit after) |
| Node Test Suite (`security`, `runtime-security`, `stage1-regression`, `community-c1`, `community-c2`) | **PASS (`24/24`)** | `24` passed, `0` failed, `0` skipped |
| Isolated Staging C2 E2E (`community_c2_verify.mjs` against `next start` + `MongoMemoryServer` + Playwright Chrome) | **PASS** | Verified 25-thread & 5-reply pagination (`<= 50`), deterministic sort tie-breaks, `12`-user & `10`-user simultaneous voting (`0` lost updates), toggle/switch mutual exclusion, author edit/delete & non-owner `403`, self/duplicate report blocks (`400`/`409`), hidden `reports` & anonymized admin queue, Playwright UI pagination, UI report modal, and exact vote snapshot rollback on simulated `500` error (`0` uncaught JS/page errors) |

---

## 5. Known Scalability Caveats & Remaining Scope
1. **Multi-Instance Serverless Rate Limiting:** `checkEndpointRateLimit` in `src/lib/privacy.ts` uses an in-memory `Map`, which bounds bursts per warm serverless container rather than globally across concurrent Vercel Lambda instances (acceptable under existing architecture; global enforcement later requires Redis/KV).
2. **Production DB Untouched:** Production Atlas M0 records, schemas, and indexes remain unchanged (`discussions`: `1` doc, `[_id_]`).
3. **Pending Stages:** Category alignment (`NEET/JEE` vs `NEET`/`JEE`), anonymous SEO/access reconciliation, discussion error status differentiation, messaging email normalization, header/mobile nav links, and Review module hardening remain scoped for **C3** and **C4**.

---

**Stopped at C2 Gate — Awaiting explicit approval before proceeding to Stage C3.**
