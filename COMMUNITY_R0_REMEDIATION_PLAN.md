# COMMUNITY REMEDIATION — R0 EXECUTION PLAN (`COMMUNITY_R0_REMEDIATION_PLAN.md`)

**Baseline Commit:** `75b6cf224d83c97c53331796aea799a67abb76b4`  
**Target Remediation Branch (Created Only Upon C1 Approval):** `feature/community-master-remediation`

---

## Stage C1 — Privacy & Security Remediation
1. **Centralized Discussion Serializer (`src/lib/discussionSerializer.ts` / `src/lib/privacy.ts`):**
   - Allowlist public discussion & reply fields (`_id`, `title`, `content`, `category`, `authorName`, `authorRole`, `createdAt`, `updatedAt`, `isEdited`, `editedAt`, `replyCount`, safe `replies[]`).
   - Strip `authorEmail`, raw `authorId`, raw `upvotes[]`, raw `downvotes[]`, internal moderation fields.
   - Return aggregate counts (`upvoteCount`, `downvoteCount`) + viewer-specific flags (`userVote: 'upvote'|'downvote'|null`, `isAuthor`, `isOP`, `permissions: { canEdit, canDelete, canReply, canVote, canReport, canModerate }`).
   - Apply serializer consistently across `GET /api/discussions`, `POST /api/discussions`, `GET /api/discussions/[id]`, `POST /api/discussions/[id]/reply`, `POST .../vote`, and SSR `src/app/discussion/page.jsx`.
2. **Input Bounds, Payload Size & Rate Limits:**
   - Enforce body size cap + validation: `title` (`3..200` chars), `content` (`5..5000` chars), `reply` (`1..3000` chars), rejecting oversized payloads (`400`/`413`) and missing/invalid inputs (`400`).
   - Apply `checkEndpointRateLimit` (`429`) to discussion creation, replies, and voting endpoints.
   - Return generic error messages on `500` (server-side diagnostic logging without PII).
3. **Files Modified/Added in C1:**
   - New helper `src/lib/discussionPrivacy.ts` (or extend `src/lib/privacy.ts`)
   - `src/app/api/discussions/route.ts`
   - `src/app/api/discussions/[id]/route.ts`
   - `src/app/api/discussions/[id]/reply/route.ts`
   - `src/app/api/discussions/[id]/vote/route.ts`
   - `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`
   - `src/app/discussion/page.jsx`, `src/app/discussion/DiscussionClient.jsx`, `src/app/discussion/[id]/page.jsx`
   - Regression unit/integration tests + `COMMUNITY_C1_SECURITY_REMEDIATION_REPORT.md`

## Stage C2 — Reliability & Database Performance
1. **Pagination:** Server-side `parsePagination(searchParams, 20, 50)` in `GET /api/discussions` returning `{ discussions, pagination: { page, limit, total, totalPages, hasNextPage, hasPreviousPage } }` (while updating `DiscussionClient.jsx` pagination controls & bounding SSR `DiscussionPage` initial fetch to first `20` items).
2. **Schema & Indexes:** Add `{ category: 1, createdAt: -1 }`, `{ createdAt: -1 }`, `{ authorId: 1, createdAt: -1 }` to `Discussion.ts` (validated in staging first).
3. **Atomic Concurrency-Safe Voting:** Replace read-modify-save in both vote endpoints with MongoDB atomic conditional updates (`findOneAndUpdate` with `$pull` / `$addToSet` preventing duplicate IDs and lost updates under parallel requests).
4. **Optimistic UI Rollback:** Snapshot previous thread/reply vote counts + `userVote`, block duplicate clicks while pending, roll back on any non-OK/network failure, and display inline/toast error feedback.
5. **Author Edit/Delete & Moderation Reporting:** Add `PATCH`/`DELETE` handlers for author-owned discussions & replies (preserving admin moderation powers + suspension checks), and add lightweight `ContentReport` model + `POST /api/discussions/[id]/report` + admin `/api/admin/reports` queue (with duplicate control and zero public reporter leakage).
6. **Files Modified/Added in C2:**
   - `src/model/Discussion.ts`, new `src/model/ContentReport.ts`
   - `src/app/api/discussions/**`, new `report/route.ts`, `src/app/api/admin/reports/route.ts`
   - `src/app/discussion/page.jsx`, `DiscussionClient.jsx`, `[id]/page.jsx`
   - Concurrency/pagination/UI rollback tests + `COMMUNITY_C2_RELIABILITY_REMEDIATION_REPORT.md`

## Stage C3 — Categories, Access/SEO Policy, Messaging & Navigation
1. **Shared Academic Categories (`src/lib/discussionCategories.ts`):** Align common academic identifiers across `teacher`, `coaching`, `school`, `student`, and `parent` (`NEET`, `JEE`, `NEET/JEE`, `BOARD`, `FOUNDATION`, `SSC`, `PSC`, `BANKING`, `OTHER`) while preserving all existing records without destructive migration.
2. **Consistent Access & SEO Policy:** Recommended **Approach B (Authenticated-only discussions)** — consistent with existing RBAC and avoiding indexing gated auth walls (`remove /discussion from src/app/sitemap.ts` OR confirm if Approach A public-read is preferred during R0 review!), plus clean `401`/`403` vs `404` states in `src/app/discussion/[id]/page.jsx` with Log In / Complete Profile CTAs, and visible error/retry state in `DiscussionClient.jsx`.
3. **Messaging Normalization:** Normalize `receiverEmail` cleanly via `.trim().toLowerCase()` (plus case-insensitive fallback or staging audit note) across `src/app/api/messages/route.ts`, `[id]/route.ts`, and `unread/route.ts`, plus add `checkUserSuspension` to `[id]/route.ts`.
4. **Desktop & Mobile Navigation:** Add consistent `/discussion` and `/library` links in `src/components/Nav.jsx` / `Header.tsx` & `MobileNav.jsx` respecting viewport fit & access policy.
5. **Files Modified/Added in C3:**
   - `src/lib/discussionCategories.ts`, `src/app/sitemap.ts`, `src/app/discussion/DiscussionClient.jsx`, `src/app/discussion/[id]/page.jsx`
   - `src/app/api/messages/route.ts`, `[id]/route.ts`, `unread/route.ts`
   - `src/components/Header.tsx`, `src/components/MobileNav.jsx`, `src/components/Nav.jsx`
   - Tests + `COMMUNITY_C3_CATEGORY_SEO_MESSAGING_REPORT.md`

## Stage C4 — Review Modules, UI Polish & Integrated QA
1. **Review API Hardening (`coaching/[id]/review/route.ts`, `schools/[id]/review/route.ts`):**
   - Sanitize all `500` responses (no raw `error.message`), add rate limits & `isValidObjectId` checks, normalize owner email comparison, validate `rating` (`1..5`), `comment`, and `replyText` in School `PATCH`, fix School `DELETE` count (`platform_reviews.length`), add suspension check to `DELETE`.
2. **ReviewSection UI (`src/components/ReviewSection.jsx`):** Fix `"Button Posting..."` typo, replace `key={idx}` with `key={review._id || idx}` (and `reply._id` in `discussion/[id]/page.jsx`), improve loading/error/duplicate states.
3. **Final Verification & Reports:** Desktop (`1440x900`, `1280x800`) + Mobile (`390x844`, `360x800`) Playwright QA, full Stage 1 + Stage 2 Community regression, `COMMUNITY_C4_UI_QA_REPORT.md`, and `COMMUNITY_MASTER_REMEDIATION_FINAL_REPORT.md`.

---

## Complete List of Files Planned for Modification Across C1–C4
- **New Files:** `src/lib/discussionPrivacy.ts`, `src/model/ContentReport.ts`, `src/app/api/discussions/[id]/report/route.ts`, `src/app/api/admin/reports/route.ts`, `tests/community-remediation.test.mjs`, stage/final reports (`COMMUNITY_C1..FINAL*.md`).
- **Existing Files Modified:** `src/model/Discussion.ts`, `src/lib/discussionCategories.ts`, `src/app/api/discussions/route.ts`, `src/app/api/discussions/[id]/route.ts`, `src/app/api/discussions/[id]/reply/route.ts`, `src/app/api/discussions/[id]/reply/[replyId]/route.ts`, `src/app/api/discussions/[id]/vote/route.ts`, `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts`, `src/app/discussion/page.jsx`, `src/app/discussion/DiscussionClient.jsx`, `src/app/discussion/[id]/page.jsx`, `src/app/sitemap.ts`, `src/app/api/messages/route.ts`, `src/app/api/messages/[id]/route.ts`, `src/app/api/messages/unread/route.ts`, `src/app/api/coaching/[id]/review/route.ts`, `src/app/api/schools/[id]/review/route.ts`, `src/components/ReviewSection.jsx`, `src/components/Header.tsx`, `src/components/MobileNav.jsx`, `src/components/Nav.jsx`.
