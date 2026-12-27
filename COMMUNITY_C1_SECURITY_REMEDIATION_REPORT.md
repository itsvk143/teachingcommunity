# COMMUNITY REMEDIATION — STAGE C1 SECURITY & PRIVACY REPORT

**Branch:** `feature/community-master-remediation` (created from `main` at `75b6cf224d83c97c53331796aea799a67abb76b4`)  
**Scope:** Stage C1 ONLY (Privacy Serialization, Server Ownership Permissions, Request Size Limits, Field Bounds, Rate Limiting, Error Sanitization). Zero database schema or index changes executed in C1.

---

## 1. Remediations Implemented

### 1.1 Centralized Allowlist Serializer & PII Removal (`src/lib/discussionPrivacy.ts`)
Replaced raw `.lean()` / Mongoose document returns across all Discussion APIs and SSR with explicit allowlist serializers:
- **`serializeDiscussionSummary` / `serializeDiscussionDetail` / `serializeDiscussionReply` / `serializeVoteResponse`**
- **Stripped Fields:** Never returns `authorEmail`, raw `authorId`, `upvotes[]`, `downvotes[]`, or raw reply author identifiers/emails to public or community clients.
- **Server-Computed Ownership & Viewer Context:**
  - Computes `isAuthor` (thread or reply owner via server `authorId`), `isOp` (reply author === thread author), `upvoteCount`, `downvoteCount`, `userVote` (`'upvote' | 'downvote' | null`), and `permissions` (`canEdit`, `canDelete`, `canReply`, `canVote`, `canModerate`).
  - Admin-only moderation action uses `moderationTargetId`, populated **only** when `viewer.isAdmin && !isAuthor`.
- **UI & SSR Updated Safely:**
  - [page.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/discussion/page.jsx) sanitizes SSR threads via `serializeDiscussionSummary` and enforces `checkUserSuspension`.
  - [DiscussionClient.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/discussion/DiscussionClient.jsx) renders `upvoteCount`, `downvoteCount`, and `userVote` without client `session.user.id` array scanning.
  - [[id]/page.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/discussion/%5Bid%5D/page.jsx) replaces email equality checks (`session?.user?.email === thread.authorEmail` / `reply.authorEmail`) with server-computed `thread.isAuthor`, `reply.isOp`, `moderationTargetId`, and `reply._id` keys.

### 1.2 Payload Size Caps, Field Bounds & Rate Limiting
- **Body Size Limit (`413`):** `parseJsonBodyWithLimit` enforces byte bounds (`32 KB` create, `16 KB` reply, `1 KB` vote) on both `Content-Length` and UTF-8 body buffer; returns `400` on malformed JSON or non-object payloads.
- **Field Bounds (`400`):** `title` `3..200` chars; `content` `5..5000` chars; `reply` `1..3000` chars.
- **Rate Limiting (`429`):** Reuses `checkEndpointRateLimit` from `src/lib/privacy.ts` keyed per authenticated user / IP:
  - List / Detail GET: `120 req / 60s`
  - Create thread: `10 req / 60s`
  - Post reply: `25 req / 60s`
  - Vote: `60 req / 60s`
- **Authorization & Error Hygiene:**
  - Enforces `401` when unauthenticated (`!sessionUser?.id`), `403` when `role === 'user'` or suspended or forbidden category, `400` on invalid `ObjectId`, `404` on missing thread/reply.
  - `DELETE` thread and `DELETE` reply routes enforce `requireAdmin()`.
  - Generic error messages on HTTP `500` (no raw `error.message` sent to clients).

---

## 2. Files Added / Modified in C1

- **Created:** `src/lib/discussionPrivacy.ts`, `tests/community-c1.test.mjs`, `COMMUNITY_C1_SECURITY_REMEDIATION_REPORT.md`
- **Modified:**
  - `src/app/api/discussions/route.ts`
  - `src/app/api/discussions/[id]/route.ts`
  - `src/app/api/discussions/[id]/reply/route.ts`
  - `src/app/api/discussions/[id]/reply/[replyId]/route.ts`
  - `src/app/api/discussions/[id]/vote/route.ts`
  - `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`
  - `src/app/discussion/page.jsx`
  - `src/app/discussion/DiscussionClient.jsx`
  - `src/app/discussion/[id]/page.jsx`
- **Database Schema / Index Changes in C1:** **None** (`src/model/Discussion.ts` unchanged; production DB untouched).

---

## 3. Verification Results

| Check | Outcome | Observed Result |
|---|---|---|
| `npm run lint` | **PASS** | `✔ No ESLint warnings or errors` |
| `npx tsc --noEmit` | **PASS** | Exit code `0` |
| `npm run build` | **PASS** | Compiled in `4.6s`, `67/67` static routes |
| `node --test tests/security.test.mjs tests/runtime-security.test.mjs tests/stage1-regression.test.mjs tests/community-c1.test.mjs` | **PASS (`20/20`)** | 20 passed, 0 failed, 0 skipped (Stage 1 + C1 unit/privacy suites) |
| Isolated Staging E2E (`community_c1_verify.mjs` against `next start` + `MongoMemoryServer` + Chrome) | **PASS** | Verified API + SSR HTML hydration (`authorEmail`/`authorId`/`upvotes`/`downvotes` absent), non-owner vs owner vs admin permissions, forged client payload rejection, `401`/`403`/`400`/`413`/`429` status codes, suspended rejection, and Playwright browser DOM rendering (`0` console/page errors) |

---

## 4. MongoDB Atlas M0 Pre-C2 Impact Assessment (Read-Only Check)

Measured via read-only inspection (no writes or index changes performed):
- **Total Collections:** `15` (`applications`, `coachings`, `consultants`, `contactmessages`, `counters`, `discussions`, `hometuitions`, `messages`, `nonteachers`, `parentprofiles`, `schools`, `studentprofiles`, `teachers`, `users`, `vacancies`)
- **Total Cluster DB Usage:** `dataSize = 0.486 MB`, `storageSize = 0.688 MB`, `indexSize = 1.395 MB` (`659` objects, `43` indexes across DB — `< 0.5%` of `512 MB` M0 quota)
- **`discussions` Collection:** `1` document; existing indexes: `[_id_]`
- **`messages` Collection:** `0` documents; existing indexes: `[_id_, receiverEmail_1]`

### Proposed Minimal C2 Database Footprint (Awaiting Approval Before C2)
1. **Minimal Discussion Indexes (no redundant indexes, no text index):**
   - `{ category: 1, createdAt: -1 }` — supports paginated category-filtered queries & SSR.
   - `{ createdAt: -1 }` — supports unfiltered `All` / admin paginated queries sorted newest-first.
   - *Estimated M0 overhead:* `< 0.02 MB` (`~20 KB`) initially; negligible write impact (`1` create/reply per user burst).
2. **Moderation Reporting (`C2.6`) M0-Friendly Option:**
   - Avoid adding a 16th collection if avoidable: embed a bounded `reports` sub-array (capped cleanly at `<= 50` unique reporters per target, stripped completely by `discussionPrivacy.ts` for non-admins) + optional `isEdited`/`editedAt` fields in `Discussion.ts` — keeping zero new collections while supporting duplicate report prevention (`reporterId` uniqueness per thread/reply) and admin review.
3. **Rollback:** Purely additive optional fields/indexes (`dropIndex` reverses any index instantly without touching documents).

---

**Stopped at C1 Gate — Awaiting explicit approval before committing/proceeding to Stage C2.**
