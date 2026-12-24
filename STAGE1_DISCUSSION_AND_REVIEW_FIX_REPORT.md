# Stage 1 Discussion & Coaching Review Fix Report

## 1. Original Issues
1. **Discussion Category Enum Mismatch:** `src/model/Discussion.ts:48` permitted only 7 categories (`General`, `Teacher`, `Non-Teacher`, `Coaching`, `School`, `Home Tuition`, `Other`), whereas frontend UI & API allowed 19+ role/exam categories (`Consultant`, `Parents`, `Student`, `NEET/JEE`, `BOARD`, `NEET`, `JEE`, `PSC`, `SSC`, `BANKING`, `FOUNDATION`, `OTHER`). Creating discussions in those categories failed Mongoose validation (`500`).
2. **Missing Authorization on Discussion Reply & Vote Routes:** `POST /api/discussions/[id]/reply`, `POST /api/discussions/[id]/vote`, and `POST /api/discussions/[id]/reply/[replyId]/vote` did not check `userRole !== 'user'` or category-level role access (`canRoleAccessDiscussionCategory`).
3. **Broken Coaching Review Persistence:** `src/app/api/coaching/[id]/review/route.ts` incremented `platform_reviews_count` and wrote `platform_reviews_rating`, neither of which existed in `src/model/Coaching.ts`. Mongoose strict mode discarded both updates, keeping `platform_rating` at `0`.

## 2. Root Cause
- Discussion categories were duplicated across 4 files (`Discussion.ts`, `discussion/page.jsx`, `discussion/new/page.jsx`, `api/discussions/route.ts`, `api/discussions/[id]/route.ts`) and drifted out of sync.
- `Coaching.ts` omitted `platform_reviews_count` and named the rating field `platform_rating` while the review handler wrote `platform_reviews_rating`.

## 3. Exact Fixes & Affected Files
- **Created `src/lib/discussionCategories.ts`:** Unified `DISCUSSION_CATEGORIES` (all 19 categories preserving legacy `"Home Tuition"` & `"Other"`), `isValidDiscussionCategory()`, `getAllowedDiscussionCategories()`, and `canRoleAccessDiscussionCategory()`.
- **Updated Discussion Schema & Routes:**
  - `src/model/Discussion.ts`: uses `DISCUSSION_CATEGORIES`.
  - `src/app/discussion/page.jsx` & `src/app/discussion/new/page.jsx`: import `getAllowedDiscussionCategories`.
  - `src/app/api/discussions/route.ts`: validates `title`/`content`, enforces `isValidDiscussionCategory` (`400`), `role !== 'user'` + `canRoleAccessDiscussionCategory` (`403`), and `checkUserSuspension`; cleans up unused `_replies` ESLint warning.
  - `src/app/api/discussions/[id]/route.ts`, `reply/route.ts`, `vote/route.ts`, `reply/[replyId]/vote/route.ts`: enforce `role !== 'user'`, `canRoleAccessDiscussionCategory` against `discussion.category` (`403`), `checkUserSuspension`, and `404` on nonexistent threads/replies.
- **Updated Coaching Schema & Review API:**
  - `src/model/Coaching.ts`: added `platform_reviews_count: { type: Number, default: 0 }` alongside existing `platform_rating`.
  - `src/app/api/coaching/[id]/review/route.ts`: recomputes and saves canonical `platform_rating` & `platform_reviews_count` accurately across `POST`, `PATCH` (edit), and `DELETE`, validates `rating` (`1..5`) and trimmed non-empty `comment` on edits, and enforces owner/admin authorization on replies/deletions and author ownership on edits.

## 4. Tests Performed & Before/After Results
- **Before:** Creating threads in `NEET/JEE` or `Parents` failed schema validation; cross-role students could reply/vote directly via API; coaching `platform_rating` stayed `0` despite submitted reviews.
- **After (Staging E2E & Regression):**
  - Teacher creates `NEET/JEE` discussion (`201`) and Parent creates `Parents` discussion (`201`).
  - Invalid category returns `400`; cross-role reply/vote returns `403`; valid peer reply & vote return `201` / `200`.
  - Submitting 5-star and 3-star coaching reviews updates `Coaching.platform_reviews_count === 2` and `Coaching.platform_rating === 4` in MongoDB; duplicate review blocked (`400`).

## 5. Remaining Limitations & Risk Assessment
- Pre-existing Coaching documents created before `platform_reviews_count` was added default `platform_reviews_count` to `0` if legacy reviews already exist until next review add/edit/delete recomputes from `platform_reviews.length`.
- **Risk:** Low — all historical discussion categories (`"Home Tuition"`, `"Other"`) and review subdocuments remain 100% compatible.
