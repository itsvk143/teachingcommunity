# TEACHINGCOMMUNITY — COMMUNITY MODULE AUDIT REPORT

**Audit Scope:** Read-only code & live-behavior audit of all Community features in `teachingcommunity`:
- Discussion Forum (`/discussion`, `/discussion/new`, `/discussion/[id]`, `/api/discussions/**`)
- Category & RBAC Rules (`src/lib/discussionCategories.ts`, `src/model/Discussion.ts`)
- Digital Library (`/library`)
- Community Institute Reviews (`src/components/ReviewSection.jsx`, `/api/coaching/[id]/review`, `/api/schools/[id]/review`)
- Community Messaging & Discovery (`src/app/api/messages/route.ts`, `src/components/Header.tsx`, `src/components/MobileNav.jsx`, `src/app/sitemap.ts`)

**Verification Basis:** Direct inspection of source files at commit `75b6cf2` and read-only HTTP/Playwright checks against `https://teachingcommunity.vercel.app/`. Zero code or database records were modified.

---

## 1. Executive Summary

The Stage 1 remediation resolved several critical community bugs (discussion category enum mismatch against `DiscussionSchema`, cross-role posting/replying/voting enforcement, `ObjectId` validation, suspension checks on post/reply/vote, and review `platform_rating` / `platform_reviews_count` persistence). However, **7 notable security, privacy, architecture, and UX defects** remain in the Community module—most importantly **member email (`authorEmail`) exposure in Discussion API responses and SSR payloads**, **category silos blocking Teacher–Student Q&A**, **unbounded memory queries with no pagination or rate limits**, and **broken public/SEO UX where `/discussion` is advertised publicly yet blocks all reads**.

---

## 2. Verified Findings (Ranked by Severity)

### [HIGH-1] Member Email PII (`authorEmail`) & Voter ID Arrays Exposed to Forum Readers
- **Files:**
  - `src/app/api/discussions/route.ts` (lines 52–63)
  - `src/app/api/discussions/[id]/route.ts` (lines 28–44)
  - `src/app/discussion/page.jsx` (lines 31–42)
  - `src/app/discussion/[id]/page.jsx` (lines 298, 388)
- **Root Cause:**
  - `GET /api/discussions` and SSR `DiscussionPage` strip `replies` before serialization, but return raw `authorEmail`, `authorId`, `upvotes[]`, and `downvotes[]` for every thread.
  - `GET /api/discussions/[id]` returns `.lean()` directly, exposing the thread author's `authorEmail` **and every `replies[].authorEmail`** to any logged-in user allowed in that category (e.g., `General`, `Home Tuition`, `NEET/JEE`).
  - Client UI (`discussion/[id]/page.jsx#L298`, `#L388`) checks `session?.user?.email === thread.authorEmail` and `reply.authorEmail === thread.authorEmail` solely to render `"Author"` / `"OP"` badges.
- **Impact:** Any registered account (student, parent, competitor institute) can scrape personal email addresses of teachers, parents, and institute staff participating in shared discussion categories.
- **Recommended Fix:** Strip `authorEmail` (and full `upvotes`/`downvotes` user-ID arrays if not needed; return `upvoteCount`, `downvoteCount`, `hasUpvoted`, `hasDownvoted`) in all non-admin `GET` and SSR payloads; compute `isAuthor` / `isOP` server-side from `authorId`.

### [HIGH-2] Unbounded Collection Queries, Missing Indexes, and Missing Rate/Size Limits
- **Files:**
  - `src/model/Discussion.ts` (lines 42–63)
  - `src/app/api/discussions/route.ts` (lines 52–54, 89–106)
  - `src/app/api/discussions/[id]/reply/route.ts` (lines 37–43)
  - `src/app/discussion/page.jsx` (line 31)
- **Root Cause:**
  - `Discussion.find(query).sort({ createdAt: -1 }).lean()` has **no `.limit()`**, **no pagination/cursor**, and **no schema indexes** on `{ category: 1, createdAt: -1 }` or `{ createdAt: -1 }` in `DiscussionSchema`.
  - `POST /api/discussions` and `POST /api/discussions/[id]/reply` impose **no maximum length** on `title` or `content` and **no endpoint rate limiting**.
  - All replies are embedded inside a single `Discussion` document (bounded by MongoDB's 16 MB BSON limit over time).
- **Impact:** Memory/bandwidth degradation and DoS/spam risk as forum activity grows.
- **Recommended Fix:** Add `.index({ category: 1, createdAt: -1 })` and `.index({ createdAt: -1 })`, add cursor/page pagination (`limit` capped at e.g. `20`–`50`), enforce `title`/`content` max lengths, and apply per-IP/user rate limits via `checkEndpointRateLimit`.

### [MEDIUM-1] Role Category Silos Prevent Teacher–Student & Coaching–Student Q&A
- **File:** `src/lib/discussionCategories.ts` (lines 31–75)
- **Root Cause:** `getAllowedDiscussionCategories(role)` uses inconsistent category strings per role:
  - `teacher` receives `['General', 'Teacher', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING', 'Home Tuition']`.
  - `coaching` receives `['General', 'Coaching', 'NEET/JEE', 'BOARD', 'FOUNDATION', 'PSC', 'BANKING']`.
  - `student` receives `['General', 'Student', 'BOARD', 'NEET', 'JEE', 'SSC', 'PSC', 'BANKING', 'OTHER', 'Other', 'Home Tuition']`.
  - `school` receives `['General', 'School']` only (no `'BOARD'` or `'FOUNDATION'`).
- **Impact:** Teachers and coaching institutes **cannot see or answer** student discussions in `'NEET'`, `'JEE'`, `'SSC'`, or `'Other'`; conversely, students **cannot see or reply** in `'NEET/JEE'` or `'FOUNDATION'`. Schools cannot access `'BOARD'` or `'FOUNDATION'`.
- **Recommended Fix:** Reconcile shared academic exam/subject categories (`NEET`, `JEE`, `NEET/JEE`, `BOARD`, `FOUNDATION`, `SSC`, `PSC`, `BANKING`) so Teachers, Coaching, Schools, and Students can interact in academic Q&A while keeping role-specific lounges (`Teacher`, `Coaching`, `Parents`, `Non-Teacher`, `Consultant`) scoped as intended.

### [MEDIUM-2] Broken Vote Optimistic Rollback, Concurrent Vote Race Conditions & Missing Self-Edit/Delete
- **Files:**
  - `src/app/discussion/[id]/page.jsx` (lines 83–180)
  - `src/app/api/discussions/[id]/vote/route.ts` (lines 52–90)
  - `src/app/api/discussions/[id]/reply/[replyId]/vote/route.ts` (lines 60–97)
  - `src/app/api/discussions/[id]/route.ts` (line 60)
  - `src/app/api/discussions/[id]/reply/[replyId]/route.ts` (line 8)
- **Root Cause:**
  - Client `handleVote` and `handleMainVote` update UI state optimistically and swallow non-OK HTTP responses (`if (!res.ok) console.error(...)`) without reverting UI state or showing an error message (e.g., if suspended or `403`).
  - Backend vote routes perform read-modify-save (`Discussion.findById` -> mutate JS array -> `.save()`), creating a **lost-update race condition** under concurrent votes.
  - `DELETE` endpoints for discussions and replies allow **only `admin`**, with no `PATCH`/`DELETE` for the thread or reply author.
- **Recommended Fix:** Revert optimistic state and alert/toast on `!res.ok`; replace read-modify-save voting with atomic MongoDB updates or retryable conditional updates; allow owners to edit/delete their own threads and replies.

### [MEDIUM-3] Anonymous Public UX / SEO Contradiction & Poor Thread Error Differentiation
- **Files:**
  - `src/app/sitemap.ts` (line 15)
  - `src/components/home/HeroSection.tsx` (line 100)
  - `src/app/page.tsx` (line 112)
  - `src/app/discussion/page.jsx` (lines 11–18)
  - `src/app/discussion/[id]/page.jsx` (lines 34–42, 232–241)
  - `src/app/discussion/DiscussionClient.jsx` (lines 19–29)
- **Root Cause & Live Observation:**
  - Live `https://teachingcommunity.vercel.app/discussion` returns `<h1>Community Discussion Access Restricted</h1>` to search crawlers and anonymous users, yet `sitemap.ts` indexes `/discussion` and both the homepage hero and footer invite all visitors to `💬 Discussion`.
  - Direct visits to `/discussion/[id]` when logged out or unauthorized fetch `/api/discussions/[id]` client-side, receive `403`, and display `"Error Loading Discussion — Discussion not found."` instead of an access/login prompt.
  - `DiscussionClient.jsx#L19-L29` ignores non-OK filter responses silently without displaying an error or retry state.
- **Recommended Fix:** Either allow safe read-only preview of `General` / public academic discussions (recommended for SEO and onboarding conversion) or remove `/discussion` from `sitemap.ts`, return clear `401/403` vs `404` states on `/discussion/[id]`, and add error/retry UI in `DiscussionClient.jsx`.

### [MEDIUM-4] Cross-Module Community Defects (Messaging Case-Sensitivity, Review Errors, React Key Anti-Patterns)
- **Files:**
  - `src/app/api/messages/route.ts` (line 31)
  - `src/app/api/coaching/[id]/review/route.ts` (line 88)
  - `src/app/api/schools/[id]/review/route.ts` (line 81)
  - `src/components/ReviewSection.jsx` (lines 229, 251)
  - `src/app/discussion/[id]/page.jsx` (line 364)
- **Verified Issues:**
  - `GET /api/messages` queries `{ receiverEmail: session.user.email }` without `.trim().toLowerCase()`, whereas `POST /api/messages` lowercases `receiverEmail` — mixed-case session emails can miss inbox messages.
  - `POST /api/coaching/[id]/review` and `POST /api/schools/[id]/review` return raw `(error as Error).message` on HTTP `500` and lack rate limiting.
  - `ReviewSection.jsx#L229` renders typo `"Button Posting..."` during submission; both `ReviewSection.jsx#L251` and `discussion/[id]/page.jsx#L364` use array index `key={idx}` instead of `_id`, which can cause stale DOM state when reviews or replies are prepended/deleted.

### [LOW-1] Discoverability, Library Completeness & LinkedIn-Style Community Feature Gaps
- **Files:** `src/components/Header.tsx`, `src/components/MobileNav.jsx`, `src/app/library/page.jsx`
- **Verified Gaps:**
  - **Header & MobileNav omit `/discussion` and `/library`:** Users navigating away from `/` have no top-bar or hamburger menu link back to Discussion or Library.
  - **Moderation & Safety:** Users have **no Report/Flag button** on threads or replies (admins only see Delete & Suspend on `/discussion/[id]`, with no central moderation queue).
  - **Discovery & Engagement Missing:** No keyword search, no sort (`Top`, `Unanswered`, `Latest`), no thread pagination, no nested replies/`@mentions`, no reply notifications/bookmarks/following, no image or PDF attachments.
  - **Digital Library (`/library`):** Marked `"Coming Soon"` — only 3 external exam links (`cvksir.in/...`) and 1 Google Form upload link are functional; the 9 remaining board/material pills are static non-clickable `<span>` badges.

---

## 3. Verification Status Matrix (Community Features)

| Area | Implemented | Verified Live (Read-Only) | Key Gaps Remaining |
|---|---|---|---|
| **Forum Feed & Categories** (`/discussion`, `/api/discussions`) | Role-filtered threads, 19 reconciled categories | Anonymous gate (`403` API, `200` Restricted UI) | Email leak (`authorEmail`), no pagination/indexes, role category silos, no search/sort |
| **Create / Reply / Vote** (`/discussion/new`, `/discussion/[id]`) | Text posts, 1-level replies, upvote/downvote, suspension checks | Staging E2E (`24/24` pre-deploy); Prod UI loads | Vote lost-update race, silent optimistic failure, no self-edit/delete, no report button |
| **Admin Moderation** (`DELETE` + `/api/admin/users/[userId]/suspend`) | Delete thread, delete reply, 1-week/permanent/lift ban | Staging verified; `401`/`403` unauth | No user-submitted report queue or audit log |
| **Institute Reviews** (`ReviewSection`, `/api/*/review`) | General vs Staff tabs, duplicate check, edit/reply/delete | UI renders on live `/coaching/[id]` | Raw `error.message` 500s, `key={idx}`, `"Button Posting..."` typo |
| **Direct Inbox** (`/inbox`, `/api/messages`) | Role checks (`can-message`), rate limit (`30/min`), `ObjectId` guard | `401` unauthenticated; `/login` gate on `/inbox` | `GET /api/messages` case-sensitive `receiverEmail` query |
| **Digital Library** (`/library`) | Static page with 3 external links + 1 Google Form | `200` desktop UI | `"Coming Soon"` placeholder; no in-platform upload/search/viewer |

---

## 4. Recommended Remediation Priority

1. **Immediate (Privacy/Performance):** Strip `authorEmail` and voter ID arrays from Discussion `GET` & SSR payloads (compute `isAuthor`/`isOP` server-side); add `DiscussionSchema` indexes, query pagination/limits, max content lengths, and rate limits.
2. **Short-Term (Security/Reliability):** Fix category alignment between teachers, coaching, schools, and students; switch votes to atomic MongoDB operators + client rollback; fix `GET /api/messages` email normalization and generic 500 errors in review routes.
3. **Product Growth:** Add Discussion/Library links to `Header`/`MobileNav`, add user Report/Flag + moderation queue, enable author edit/delete, keyword search + sorting, and turn `/library` into a searchable/paginated resource repository.
