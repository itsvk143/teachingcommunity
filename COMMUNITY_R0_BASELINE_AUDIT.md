# COMMUNITY REMEDIATION — R0 BASELINE AUDIT (`COMMUNITY_R0_BASELINE_AUDIT.md`)

**Project:** `teachingcommunity` | **Baseline Commit:** `75b6cf224d83c97c53331796aea799a67abb76b4` (`main` == `origin/main`)  
**Mode:** Strict Read-Only Audit (Zero code, schema, DB, or branch changes executed in R0)  
**Reference:** `COMMUNITY_AUDIT_REPORT.md` + fresh source & live verification (`2026-12-24`)

---

## 1. Git & Environment Baseline Confirmation
- **Repository Path:** `/Users/laxmikumari/Desktop/web/teachingcommunity`
- **Active Branch:** `main` at `75b6cf224d83c97c53331796aea799a67abb76b4` (`origin/main` identical)
- **Backup Branches Verified:** `backup/pre-remediation` (`9ac7d57`), `verify/staging-checkpoint` (`2b11fe4`)
- **Feature Branch Check:** `feature/community-master-remediation` does **not** exist yet (deferred until C1 approval so R0 leaves Git history untouched).
- **Live Verification Observations (Read-Only):**
  - `GET https://teachingcommunity.vercel.app/api/discussions` -> HTTP `403` `{"error":"Unauthorized: Complete registration to view discussions."}`
  - `GET https://teachingcommunity.vercel.app/api/discussions/000000000000000000000000` -> HTTP `403`
  - `GET https://teachingcommunity.vercel.app/discussion` -> HTTP `200` rendering `"Community Discussion Access Restricted"`

---

## 2. Finding-by-Finding Audit & Classification Matrix

Classifications: `CONFIRMED`, `PARTIALLY CONFIRMED`, `NOT REPRODUCIBLE`, `ALREADY FIXED`, `NEW RELATED DEFECT`

| ID | Finding | Classification | Source Evidence | Stage | DB Change? |
|---|---|---|---|---|---|
| **F1** | Member `authorEmail`, `authorId`, and voter ID arrays (`upvotes[]`, `downvotes[]`) returned in Discussion APIs & SSR | **CONFIRMED** | `src/app/api/discussions/route.ts#L52-L63,#L141`; `[id]/route.ts#L28-L44`; `reply/route.ts#L96-L97`; `vote/route.ts#L92-L96`; `reply/[replyId]/vote/route.ts#L99-L103`; `discussion/page.jsx#L31-L42`; `discussion/[id]/page.jsx#L298,#L388` | C1 | No |
| **F2** | No request payload/field length caps or rate limits on Discussion create, reply, or vote | **CONFIRMED** | `src/app/api/discussions/route.ts#L89-L115`; `reply/route.ts#L38-L44`; `vote/route.ts`; `reply/[replyId]/vote/route.ts` (zero `checkEndpointRateLimit`, zero `maxlength`) | C1 | No |
| **F3** | Unbounded collection scan in `GET /api/discussions` and SSR `DiscussionPage` (no `.limit()`, no pagination) | **CONFIRMED** | `src/app/api/discussions/route.ts#L52-L54`; `src/app/discussion/page.jsx#L31-L39` | C2 | Index only |
| **F4** | Zero query indexes on `DiscussionSchema` (`category`, `createdAt`, `authorId`) | **CONFIRMED** | `src/model/Discussion.ts#L42-L63` | C2 | Yes (staging first) |
| **F5** | Concurrent vote lost-update race (`findById` -> mutate JS array -> `.save()`) | **CONFIRMED** | `src/app/api/discussions/[id]/vote/route.ts#L52-L90`; `.../reply/[replyId]/vote/route.ts#L60-L97` | C2 | No |
| **F6** | Optimistic vote UI does not roll back or alert user on HTTP failure (`401`/`403`/`429`/`500`) | **CONFIRMED** | `src/app/discussion/[id]/page.jsx#L83-L180` | C2 | No |
| **F7** | Authors cannot edit or delete their own discussions or replies (admin-only `DELETE`) | **CONFIRMED** | `src/app/api/discussions/[id]/route.ts#L60`; `.../reply/[replyId]/route.ts#L8`; no `PATCH` endpoints | C2 | Optional optional edit/soft-delete timestamps |
| **F8** | No user reporting / content flagging or moderation log | **CONFIRMED** | `src/app/discussion/[id]/page.jsx` (admin-only Restrict/Delete); zero report endpoints | C2 | Minimal report mechanism if approved |
| **F9** | Role category silos prevent Teacher–Student & Coaching–Student academic Q&A (`NEET/JEE` vs `NEET`/`JEE`, etc.) | **CONFIRMED** | `src/lib/discussionCategories.ts#L31-L75` | C3 | Staging migration check if remapped |
| **F10** | Anonymous SEO / Access contradiction (`/discussion` in `sitemap.ts` + Hero/Footer vs `403` blocked UI) & `403` shown as `"Discussion not found"` on `/discussion/[id]` | **CONFIRMED** | `src/app/sitemap.ts#L15`; `HeroSection.tsx#L100`; `src/app/page.tsx#L112`; `src/app/discussion/page.jsx#L11-L18`; `src/app/discussion/[id]/page.jsx#L34-L42,#L232-L241` | C3 | No |
| **F11** | `DiscussionClient.jsx` ignores non-OK category fetch errors silently | **CONFIRMED** | `src/app/discussion/DiscussionClient.jsx#L19-L29` | C3 | No |
| **F12** | `GET /api/messages` queries `receiverEmail` case-sensitively without `.trim().toLowerCase()` | **CONFIRMED** | `src/app/api/messages/route.ts#L31` (vs normalized `POST` at `#L84,#L152`) | C3 | Legacy index/query note |
| **F13** | **NEW RELATED DEFECT:** `PATCH` / `DELETE /api/messages/[id]` & `GET /api/messages/unread` also compare/query `receiverEmail` case-sensitively, and `[id]/route.ts` lacks `checkUserSuspension` | **NEW RELATED DEFECT** | `src/app/api/messages/[id]/route.ts#L29,#L62`; `src/app/api/messages/unread/route.ts#L15` | C3 | No |
| **F14** | `Header.tsx`, `MobileNav.jsx`, and `Nav.jsx` omit `/discussion` and `/library` navigation links | **CONFIRMED** | `src/components/Header.tsx`; `src/components/MobileNav.jsx`; `src/components/Nav.jsx` | C3 | No |
| **F15** | Coaching & School review APIs leak raw `error.message` on HTTP `500` and lack rate limiting | **CONFIRMED** | `src/app/api/coaching/[id]/review/route.ts#L88,#L177,#L236`; `src/app/api/schools/[id]/review/route.ts#L81,#L166,#L219` | C4 | No |
| **F16** | **NEW RELATED DEFECT:** `schools/[id]/review/route.ts` lacks `PATCH` rating (`1..5`) / non-empty `comment` validation, `DELETE` decrements `platform_reviews_count` unconditionally (can go negative or drift), `coaching`/`schools` `PATCH`/`DELETE` lack `isValidObjectId(sessionUserId)` / case-normalized owner email check & non-empty `replyText` check | **NEW RELATED DEFECT** | `src/app/api/schools/[id]/review/route.ts#L118,#L138-L161,#L198-L216`; `src/app/api/coaching/[id]/review/route.ts#L25,#L120-L137` | C4 | No |
| **F17** | `ReviewSection.jsx` has `"Button Posting..."` typo (`#L229`) and uses `key={idx}` (`ReviewSection.jsx#L251`, `discussion/[id]/page.jsx#L364`) | **CONFIRMED** | `src/components/ReviewSection.jsx#L229,#L251`; `src/app/discussion/[id]/page.jsx#L364` | C4 | No |
| **F18** | Discussion `POST /reply` / `vote` role checks & Coaching `platform_rating` Stage 1 persistence fixes | **ALREADY FIXED** | Verified in `src/app/api/discussions/[id]/reply/route.ts`, `coaching/[id]/review/route.ts#L78-L85`, `stage1-regression.test.mjs` | — | No |

---

## 3. Detailed Reproduction & Impact Notes

- **F1 (Email & Voter Leakage):** A logged-in user (including any Student or Parent in `General` / `Home Tuition`) calls `GET /api/discussions` or `GET /api/discussions/<id>`. The JSON body returns `authorEmail` at the thread root and inside every `replies[i].authorEmail`, plus all `upvotes[]` / `downvotes[]` user ID strings. SSR `DiscussionPage` serializes the same `authorEmail` inside RSC hydration props.
- **F5 & F6 (Concurrent Votes & Client Desync):** Two concurrent `POST /api/discussions/<id>/vote` requests read the same `discussion.upvotes` array before saving, causing the second save to overwrite the first. In the browser, if the server rejects with `403` (e.g., suspended user) or `429`/`500`, `DiscussionThread` keeps the green/red highlighted vote state until page reload.
- **F9 (Category Silo):** A `student` posting a question in `NEET` or `JEE` cannot be seen by any `teacher` or `coaching` user because `getAllowedDiscussionCategories('teacher')` grants `'NEET/JEE'` and `'FOUNDATION'`, not `'NEET'` or `'JEE'`.
- **F10 & F11 (Anonymous & Filter UX):** Navigating to `https://teachingcommunity.vercel.app/discussion/<id>` logged out calls `GET /api/discussions/<id>`, gets `403`, and `fetchThread()` (`discussion/[id]/page.jsx#L37`) throws `new Error("Discussion not found")` indiscriminately. In `DiscussionClient.jsx#L19-L29`, switching categories on a failed API call leaves loading/list stale with zero error banner.
- **F13 & F16 (New Related Defects):** Any mixed-case account email stored on a `User` JWT misses `PATCH`/`DELETE /api/messages/[id]` ownership (`msg.receiverEmail !== session.user.email`) and shows `unread: 0` in `GET /api/messages/unread`. On School reviews, sending `{ reviewId, rating: 99, comment: "   " }` in `PATCH` persists invalid out-of-range ratings, and `DELETE` on a nonexistent `reviewId` decrements `platform_reviews_count` without checking if `$pull` removed a subdocument.
