# DATABASE_INTEGRITY_REPORT.md

**Project:** `teachingcommunity`  
**Database:** MongoDB + Mongoose 8.10

## 1. Non-Destructive Verification
- **Zero records deleted**, **zero collections dropped**, **zero production data modified** during remediation.
- **No destructive migrations executed.**

## 2. Database Connection Safety (`src/lib/dbConnect.ts`)
- **Finding:** Outside `NODE_ENV === 'production'`, missing `MONGODB_URI` silently fell back to `'mongodb://localhost:27017/coachingreview'`.
- **Fix:** Removed the hardcoded localhost fallback. `dbConnect()` now throws an explicit configuration error whenever `MONGODB_URI` is undefined in any environment, and catches connection failures without leaking connection string credentials.

## 3. Schema Integrity Fixes
1. **`src/model/User.js`:**
   - Added `'parent'` and `'student'` to the `role` enum (matching existing `/parents`, `/students`, `/api/messages`, and `/api/user/can-message` workflows).
   - Added `required: true`, `lowercase: true`, and `trim: true` to `email` while maintaining `unique: true`.
2. **`src/model/Message.ts`:**
   - Added `'parent'`, `'student'`, and `'user'` to `senderRole` enum so parent/student messages and user replies do not fail Mongoose enum validation.
3. **`src/model/NonTeacher.ts`:**
   - Fixed `dobVisibility` enum from `['LECTURER', 'HOD', ...]` (copy-paste error) to `['everyone', 'hr_only', 'mask_year']`, matching `default: 'everyone'` and the UI options.

## 4. Referential & Ownership Integrity
- All update/delete routes now validate MongoDB `ObjectId`s via `isValidObjectId()` before querying.
- Profile creation endpoints use `upgradeUserRoleSafely()` (`User.updateOne({ _id, role: 'user' }, { $set: { role } })`) so existing `admin`, `hr`, and primary roles are never overwritten.
- Ownership keys (`email`, `userEmail`, `owner_user_id`, `postedBy`) and verification/approval flags (`isVerified`, `is_verified`, `isApproved`, `is_approved`) are stripped from non-admin update payloads.

## 5. Recommended Future Non-Destructive Migrations (Optional / Not Executed)
1. **Normalize legacy mixed-case `email` / `userEmail` values** in `users`, `teachers`, `non-teachers`, `parentprofiles`, and `studentprofiles` after checking for case-insensitive duplicates.
2. **Add an index on `unique_id`** in `Teacher.ts` and `NonTeacher.ts` (if not already created by `unique: true`) and verify existing unique indexes in MongoDB.
3. **Coaching review rating field cleanup:** `src/app/api/coaching/[id]/review/route.ts` writes `platform_reviews_rating` on `POST`/`PATCH` and `platform_rating` on `DELETE`, whereas `Coaching.ts` defines `platform_rating`. Standardizing this in a coordinated read/write check is recommended once `CoachingProfileView.jsx` expectations are verified in staging.
