# TeachingCommunity — Database Architecture & Integrity Audit

**Database Stack:** MongoDB + Mongoose `^8.10.0` (`src/lib/dbConnect.ts`)  
**Fail-Safe Connection Behavior:** `src/lib/dbConnect.ts` throws immediately if `process.env.MONGODB_URI` is missing (no localhost fallback) and caches connections on `global.mongoose`.  
**Total Schemas Audited:** **14** models in `src/model/`.

---

## 1. Complete Inventory of All 14 Mongoose Models

### 1. `User` (`src/model/User.js`)
- **Purpose:** Core authentication identity & RBAC account.
- **Fields:** `name` (String, trim), `email` (String, required, **unique**, lowercase, trim), `password` (String, optional for OAuth-only), `role` (enum: `["user", "admin", "hr", "coaching", "consultant", "teacher", "non-teacher", "school", "parent", "student"]`, default `"user"`), `isSuspended` (Boolean, default `false`), `suspensionEndDate` (Date, default `null`), `createdAt` (Date).
- **Critical Architectural Gaps:**
  1. Single scalar `role` prevents clean multi-role representation for users who own multiple stakeholder profiles.
  2. Missing `emailVerified` (`Date`), `verificationToken`, `resetPasswordToken`, `resetPasswordExpires`, `image`, `authProvider`, `lastLoginAt`, `timestamps`.

### 2. `Teacher` (`src/model/Teacher.ts`, 196 lines)
- **Required:** `name`, `email` (`unique`), `slug` (`unique`). Counter auto-generates `unique_id` (`T10000001+` via `Counter`).
- **Key Optional Fields:** `phone` (`10`-digit regex), `whatsapp` (`10`-digit regex), `contactVisibility` (`everyone | hr_only`), `categories[]`, `category`, `designation` (enum `LECTURER..CLUSTER HEAD`), `gender`, `maritalStatus`, `subject[]`, `education`, `experience`, `state`, `nativeState`, `preferedState[]`, `currentlyWorkingIn`, `city` (indexed), `exams[]` (indexed), `age`, `dob`, `dobVisibility`, `photoUrl`, `about`, `qualifications` (`ug`, `pg`, `doctorate`, `professional[]`), `educationalQualification[]`, `currentInstitute`, `currentEmployeeCode`, `previousInstitutes`, `previousEmployeeCodes`, `ctc`, `resumeLink`, `teachingVideoLink`, `socialLinks`, `isVerified`, `sequence` (indexed).
- **Gaps / Bugs:**
  - **No `owner_user_id` ObjectId (`ref: 'User'`)** — ownership relies solely on `email` string!
  - `email` does **not** set `lowercase: true` in schema (unlike `User.js`), creating risk if admin updates `email` with mixed case.
  - `photoUrl`, `resumeLink`, `teachingVideoLink` lack URL validation (`"Hhh"` and `"Physics terminal"` stored in live production DB!).
  - Missing `timestamps`? Has `{ timestamps: true }` at bottom, good.

### 3. `NonTeacher` (`src/model/NonTeacher.ts`, 190 lines)
- **Required:** `name`, `email` (`unique`), `slug` (`unique`). Auto-generates `unique_id` (`A...` via `Counter`).
- **Key Optional Fields:** Same contact/visibility/location structure as `Teacher`, plus `jobRole[]`, `country`, `address`, `nationality`, `religion`, `languages[]`, `careerObjective`, `educationalQualification[]`, `technicalSkills[]`, `workExperience[]`, `keySkills[]`, `certifications[]`, `introVideoLink`, `isVerified`, `sequence` (indexed).
- **Gaps:** No `owner_user_id` ObjectId (`ref: 'User'`), no `lowercase: true` on `email`, no index on `jobRole`/`city`/`state`.

### 4. `Coaching` (`src/model/Coaching.ts`, 323 lines)
- **Required:** `coaching_id` (`unique`), `name`, `slug` (`unique`). Auto-generates `unique_id` (`C...`).
- **Key Fields:** Brand/center info, nested `categories[{ key, exams[{ name, courses }] , subjects }]`, `mode[]`, `medium[]`, address/geo coords, `phone_primary` (`10`-digit regex), `email`, `contact_visibility`, fees (`fee_range_min`, `fee_range_max`, `course_fees[]`), faculty (`faculty_count`, `top_faculties`, `student_count`), facilities booleans, `top_results[]`, `google_reviews_list[]`, `platform_rating`, `platform_reviews[]` (with `review_category: 'general' | 'staff'` and `reply`), `owner_user_id` (String), `claim_status`, `is_approved`, `is_verified`.
- **CRITICAL SCHEMA MISMATCH BUG:** `src/app/api/coaching/[id]/review/route.ts:67,81` updates `platform_reviews_count` (`$inc`) and `platform_reviews_rating`, **neither of which exists in `CoachingSchema`**! Mongoose `strict: true` silently drops both updates, leaving `platform_rating` permanently at `0`.
- **Gaps:** `owner_user_id` is `String` instead of `ObjectId` ref `'User'`; `email` lacks `lowercase: true` and unique/owner index; no indexes on `city`, `state`, `is_approved`, `owner_user_id`.

### 5. `School` (`src/model/School.ts`, 301 lines)
- **Required:** `school_id` (`unique`), `name`, `slug` (`unique`). Auto-generates `unique_id` (`S...`, indexed).
- **Key Fields:** `school_type`, `board[]`, `medium[]`, `founded_year`, `gender_type`, `phone_primary`, `email`, address/geo, `principal_name`, `total_teaching_staff`, `class_range`, `streams_offered[]`, `subjects_offered[]`, admission dates/fees, facilities & safety booleans, `platform_rating`, `platform_reviews_count`, `platform_reviews[]`, `faqs[]`, policies (`terms_conditions`, `mandatory_disclosure`, etc.), `owner_user_id` (String), `is_approved`, `is_verified`.
- **Gaps:** `owner_user_id` stored as `String`, no index on `city`/`board`/`owner_user_id`; `[id]/page.jsx:17` performs full-collection scan `School.find({}).lean()` when short ID passed.

### 6. `Consultant` (`src/model/Consultant.ts`, 104 lines)
- **Required:** `consultant_id` (`unique`), `name`, `brand_name`, `slug` (`unique`), `email`. Auto-generates `unique_id` (`CONS...`).
- **Key Fields:** `description`, `consultation_fee`, address, `phone` (`10`-digit regex), `website_url`, `logo_url`, `owner_user_id` (`ObjectId` ref `'User'`), `is_approved`.
- **Gaps:** Only model using `ObjectId` `ref: 'User'` for `owner_user_id`, yet `email` has no index/lowercase, and schema lacks `specializations[]`, `services[]`, `is_verified`, or review support.

### 7. `Vacancy` (`src/model/Vacancy.ts`, 155 lines)
- **Required:** `jobTitle`, `companyName`, `location`, `jobType` (`Full Time | Part Time | Contract | Per Class`), `description`, `contactEmail`.
- **Key Fields:** `numberOfOpenings`, `requirements[{ subject, count }]`, `selectionProcess` (`writtenTest`, `teacherDemo`, `studentDemo`, `interview`), `experience`, `stream[]`, `exam[]`, `salaryMin`, `salaryMax`, `salary`, `contactPhone`, `googleFormLink`, `isApproved` (boolean), `country`, `state`, `city`, `subject`, `postedBy` (`String`), `posterRole`, `vacancyCategory` (`Teaching | Non-Teaching`).
- **Gaps:**
  - `postedBy` is `String` (even though `GET /api/vacancies` calls `.populate({ path: 'postedBy', model: User })` — relies on string-to-ObjectId coercion, whereas `ObjectId` type + index would be clean and fast).
  - **No `status` (`Open | Closed | Expired`), `expiresAt`, or `isApproved` index**.
  - Notice hot-reload patch at lines 139-149 manually mutating schema paths (`selectionProcess`).

### 8. `Application` (`src/model/Application.ts`, 33 lines)
- **Required:** `vacancyId` (`ObjectId` ref `Vacancy`, indexed), `userId` (`ObjectId` ref `User`, indexed). Compound **unique** index `{ vacancyId: 1, userId: 1 }`.
- **Gaps:** Minimal 3-field schema (`vacancyId`, `userId`, `appliedAt`). **Zero `status`, `coverLetter`, `resumeUrlSnapshot`, `notes`, or `updatedBy` fields** — cannot power any ATS workflow.

### 9. `HomeTuition` (`src/model/HomeTuition.ts`, 88 lines)
- **Required:** `name`, `userEmail` (indexed), `contact`, `location`, `subject`, `classGrade`.
- **Key Fields:** `role` (`Student | Parent`), `city`, `country`, `state`, `budget`, `description`, `mode` (`Online | Offline`), `studentGender`, `tuitionType` (`One-to-One | Group`), `tutorGenderPreference`.
- **CRITICAL TTL INDEX:** `HomeTuitionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 })` **automatically hard-deletes posts after 30 days** without archiving or notifying the user!
- **Gaps:** Uses `userEmail` string rather than `userId` (`ObjectId`); no `owner_user_id` check in some fallback lookups.

### 10. `ParentProfile` (`src/model/ParentProfile.ts`, 59 lines)
- **Required:** `userEmail` (`unique`, indexed), `name`, `contact` (`10`-digit regex), `address`, `numberOfChildren` (min `1`), `children[{ age, classGrade, school, gender }]`.
- **Gaps:** **Bug in `src/app/api/user/can-message/route.ts:28` & `src/app/teacherspublic/[id]/page.jsx`:** external callers query `{ email }` instead of `{ userEmail }`, returning false/null! No `userId` `ObjectId` reference. Child records (`age`, `school`, `gender`, `classGrade`) should never be exposed outside owner/admin.

### 11. `StudentProfile` (`src/model/StudentProfile.ts`, 110 lines)
- **Required:** `userEmail` (`unique`, indexed), `name`, `contact`, `address`, `classGrade`, `school`, `dob` (`Date`).
- **Key Optional Fields:** `favoriteSubjects`, `about`, `friendsDetails`, `location`, `languages`, `schoolSentiment`, `schoolFeedback`, `hobbies`, `parentsDetails`, `goals`, `visionFiveYears`, `visionTenYears`, `strength`, `weakness`, `otherDetails`.
- **Gaps:** Same `{ email }` vs `{ userEmail }` query mismatch bug in `can-message` & `teacherspublic/[id]`. Contains highly sensitive minor/student data (`dob`, `friendsDetails`, `parentsDetails`, `school`, `address`, `contact`) requiring strict privacy controls. No `userId` `ObjectId` reference.

### 12. `Message` (`src/model/Message.ts`, 64 lines)
- **Required:** `senderId` (`ObjectId` ref `User`), `senderRole`, `senderName`, `receiverEmail` (indexed), `subject`, `content`. `read` boolean, optional `replyToMessageId`.
- **Gaps:** **Receiver is stored by `receiverEmail` string rather than `receiverId` (`ObjectId`)** — breaks if a user changes their email or if sender queries don't match case! No index on `senderId` or `{ receiverEmail, read }` compound index for `unread` queries, no conversation `threadId`, no attachments.

### 13. `Discussion` (`src/model/Discussion.ts`, 66 lines)
- **Required:** `title`, `content`, `category`, `authorId` (String), `authorEmail`. Embedded `replies[]` subdocuments with `upvotes[]`/`downvotes[]`.
- **CRITICAL SCHEMA MISMATCH BUG (`line 48`):** `category` enum only allows `["General", "Teacher", "Non-Teacher", "Coaching", "School", "Home Tuition", "Other"]`. Meanwhile `/discussion/new` and `/api/discussions` allow `"Consultant"`, `"Parents"`, `"Student"`, `"BOARD"`, `"NEET"`, `"JEE"`, `"SSC"`, `"PSC"`, `"BANKING"`, `"NEET/JEE"`, `"FOUNDATION"`, `"OTHER"` — all of which **fail Mongoose validation on `POST /api/discussions`!**
- **Gaps:** No indexes (`category`, `createdAt`, `authorId`); `replies` stored inline inside single document (bounded by 16MB MongoDB doc limit if threads grow large).

### 14. `Counter` (`src/model/Counter.ts`, 10 lines)
- **Fields:** `_id` (`String`), `seq` (`Number`, default `10000000`). Used by pre-save hooks on `Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`.

---

## 2. Missing Ecosystem Models (Not Implemented)

To realize the LinkedIn + Naukri + Education Ecosystem vision, **no collections currently exist** for:
1. **Organization / User-Role Membership (`UserRole` / `OrganizationMember`)** — needed so one `User` can hold multiple roles cleanly without duplicate accounts.
2. **`TutorProfile` & `TuitionEnquiry`** — separated from student/parent tuition request posts.
3. **`Connection` / `Follow`** — social graph & institute followers.
4. **`Post` / `FeedItem` / `Group`** — network feed & communities beyond flat Q&A.
5. **`Notification`** — persistent user notifications.
6. **`SavedVacancy` / `JobAlert`** — job bookmarking & alert preferences.
7. **`LibraryMaterial`** — structured notes, PYQs, PDFs, author links.
8. **`Subscription` / `PaymentTransaction`** — monetization / SaaS plans.

---

## 3. Data Integrity & Multi-Role Ownership Assessment

**Question:** Can one user legitimately hold multiple stakeholder roles (e.g., Teacher + Tutor + Consultant + Institute Owner) without creating duplicate accounts?
- **Partially in UI, Broken in Role Model:** A single `User` (one email) can already own a `Teacher`, `Coaching`, `School`, `Consultant`, and `Parent` record simultaneously, and `/dashboard` displays **all** owned profiles together (`Promise.allSettled` across 7 endpoints).
- **Root Architectural Conflict:**
  1. `User.role` is a **single string**, so `/vacancies` gate, `/discussion` category gate, and `ReviewSection` (`staff` vs `general` review) only see ONE role.
  2. Ownership keys are inconsistent across the 8 user-linked schemas (`email`, `userEmail`, `owner_user_id: String`, `owner_user_id: ObjectId`, `postedBy: String`, `authorId: String`, `senderId: ObjectId`, `userId: ObjectId`).
  3. **Recommendation (Non-destructive):** Keep existing string keys for backward compatibility, gradually add `ownerUserId: ObjectId (ref: 'User')` + `roles: [String]` on `User`, and derive permissions from union of owned profiles + roles rather than forcing separate accounts.
