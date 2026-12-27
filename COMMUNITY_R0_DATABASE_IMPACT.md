# COMMUNITY REMEDIATION — R0 DATABASE IMPACT ASSESSMENT (`COMMUNITY_R0_DATABASE_IMPACT.md`)

**Baseline Commit:** `75b6cf224d83c97c53331796aea799a67abb76b4`  
**Constraint:** Read-only assessment; zero production database writes, index builds, or migrations performed.

---

## 1. Existing Models & Current Index State

| Model | Collection | Existing Indexes | Relevant Fields & Gaps |
|---|---|---|---|
| `Discussion` (`src/model/Discussion.ts`) | `discussions` | Only `_id` (default) | `category` (enum 19 values), `authorId`, `authorEmail`, `upvotes[]`, `downvotes[]`, `replies[]`. Missing compound query indexes; missing optional `editedAt` / `isDeleted` / `reports` if C2 adds edit/soft-delete/moderation. |
| `Message` (`src/model/Message.ts`) | `messages` | `_id`, `receiverEmail` (single-field index) | Queries sort by `{ createdAt: -1 }` filtered by `receiverEmail` and `{ receiverEmail, read: false }`. Legacy rows might theoretically store mixed-case `receiverEmail`, though `POST` lowercases. |
| `Coaching` (`src/model/Coaching.ts`) | `coachings` | `coaching_id`, `slug`, `unique_id` | Embedded `platform_reviews[]`, `platform_rating`, `platform_reviews_count`. No community index gap causing failures; `DELETE` accurately recounts array length. |
| `School` (`src/model/School.ts`) | `schools` | `school_id`, `slug`, `unique_id` | Embedded `platform_reviews[]`, `platform_rating`, `platform_reviews_count`. **Bug in `DELETE` route:** `$inc: { platform_reviews_count: -1 }` can drift negative if `reviewId` did not match; fix in code by setting `platform_reviews.length` (matching Coaching). |

---

## 2. Proposed Index Changes (C2 — Staging Validation First)

| Collection | Proposed Index | Query Pattern Supported | Duplicates Existing? | Write / Storage Overhead | Production Action Needed? |
|---|---|---|---|---|---|
| `discussions` | `{ category: 1, createdAt: -1 }` | Category-filtered paginated forum list (`GET /api/discussions?category=X`) and SSR `DiscussionPage` | No | Low (~1 index entry per thread; `discussions` is low write throughput) | Yes — additive background index build only after explicit approval |
| `discussions` | `{ createdAt: -1 }` | Unfiltered/All feed sorted newest-first + admin listing | No | Low | Yes — additive background index build |
| `discussions` | `{ authorId: 1, createdAt: -1 }` | Future/owner lookup ("My Discussions") and moderation audit queries | No | Low | Optional / Low overhead |
| `messages` | `{ receiverEmail: 1, read: 1, createdAt: -1 }` | Replaces full sort over `receiverEmail` scan for `GET /api/messages` and covering count for `GET /api/messages/unread` | Subsumes `{ receiverEmail: 1 }` if needed | Low | Optional — verify in staging explain-plan; keep existing `receiverEmail` index untouched unless approved |

*Note: Disable/avoid automatic `autoIndex` reliance in production; document exact `createIndex(..., { background: true })` commands separately for approval after staging verification.*

---

## 3. Proposed Optional Additive Schema Changes

1. **`DiscussionSchema` (C2.5 & C2.6):**
   - Optional additive fields (safe defaults, backward compatible with all existing threads):
     - `isEdited: { type: Boolean, default: false }`, `editedAt: { type: Date }` on both `DiscussionSchema` and `ReplySchema`.
     - Soft-delete flags if deletion retention policy uses soft-delete (`isDeleted: { type: Boolean, default: false }`, `deletedAt: { type: Date }`, `deletedBy: { type: String }`) — OR atomic `$pull` for replies / `findByIdAndDelete` if hard-delete is preferred. Documented cleanly before C2.
     - Minimal `DiscussionReport` model (or embedded bounded `reports[]` sub-array vs dedicated lightweight `ContentReport` collection): **recommended** a dedicated `ContentReport` collection (`targetType: 'discussion'|'reply'`, `discussionId`, `replyId`, `reporterId`, `reason`, `details`, `status: 'pending'|'reviewed'|'dismissed'`, `reviewedBy`, `moderationNote`, unique `{ targetType, discussionId, replyId, reporterId }` index) to prevent duplicate/abusive reports without exposing reporter identity or bloating `Discussion` documents! Requires approval in C2.

---

## 4. Migration & Rollback Impact Assessment

1. **Categories (C3.1):** If we align shared exam categories (`NEET`, `JEE`, `NEET/JEE`, `BOARD`, `FOUNDATION`, `SSC`, `PSC`, `BANKING`), keeping `'NEET/JEE'` AND `'NEET'` / `'JEE'` accessible cleanly avoids breaking any existing stored `Discussion.category` values (**zero forced data rewrite required!**). If canonical merging is preferred, a reversible dry-run staging script can be prepared separately.
2. **Messaging Case Normalization (C3.5):** Normalizing `session.user.email.trim().toLowerCase()` in `GET /api/messages`, `GET /api/messages/unread`, and `PATCH`/`DELETE /api/messages/[id]` handles all newly created lowercase messages safely. If any legacy production `Message` has mixed-case `receiverEmail`, a case-insensitive exact match (`{ $regex: ^escaped$, $options: 'i' }` only for `messages/[id]` fallback) or a read-only dry-run audit script can identify count before any optional normalization migration.
3. **Rollback:** All schema additions use optional fields/defaults; rolling back code does not corrupt or break existing `discussions`, `messages`, `coachings`, or `schools` documents.
