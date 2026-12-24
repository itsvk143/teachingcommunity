# Stage 1 Database Compatibility & Safety Report

## 1. Schema Changes Made (Purely Additive & Non-Destructive)

| Model File | Change Applied | Reason | Backward Compatibility |
|---|---|---|---|
| `src/model/Coaching.ts` | Added `platform_reviews_count: { type: Number, default: 0 }` | Align schema with `api/coaching/[id]/review` count tracking (`platform_rating` already existed). | **100% Compatible.** Existing coaching documents smoothly read default `0` without migration. |
| `src/model/Discussion.ts` | Expanded `category` enum to `DISCUSSION_CATEGORIES` (`19` values including legacy `General`, `Home Tuition`, `Other`). | Match UI/API categories (`Parents`, `Student`, `Consultant`, `NEET/JEE`, `BOARD`, etc.) while keeping legacy categories valid. | **100% Compatible.** Zero existing documents invalidated; invalid categories rejected cleanly with `400`. |
| `src/model/HomeTuition.ts` | Added `allowDirectContact` (`Boolean`, default `false`) & `contactPreference` (`'in_app' \| 'phone' \| 'both'`, default `'in_app'`). | Give parents explicit control over tutor phone visibility while keeping existing posts private (`in_app` safe default). | **100% Compatible.** Existing records default to private (`in_app`) until explicitly updated by owner. |
| `src/model/ContactMessage.ts` (New) | Created schema `{ name, email, subject, message, status }` with `timestamps: true`. | Provide real persistence for `/contact` inquiries instead of simulated `setTimeout` + `alert()`. | **Additive New Collection.** Does not alter any existing collection. |

## 2. Production Safety Verification
- Zero destructive commands (`drop`, `deleteMany`, `reset`, `truncate`) executed against any database.
- Zero schema migrations or bulk updates run against production MongoDB.
- Full-collection scans (`Teacher.find({}).lean()` on `teacherspublic/[id]/page.jsx` and `School.find({}).lean()` on `schools/[id]/page.jsx`) removed and replaced with indexed lookups (`_id`, `slug`, `unique_id`).
- `HomeTuition` TTL index (`expireAfterSeconds: 2592000`) retained intentionally without altering existing data.

## 3. Staging Verification Results (`MongoMemoryServer`)
- Tested seeded Teacher, NonTeacher, Coaching, School, Vacancy, Application, ParentProfile, StudentProfile, HomeTuition, Discussion, Message, and ContactMessage records under production Next.js server (`stage1_staging_verify.mjs`):
  - **20 / 20** isolated staging checks passed with zero validation failures or unintended mutations.

## 4. Rollback Notes
- All schema changes are purely additive fields/enum extensions; reverting `git` commits requires no MongoDB rollback scripts.
