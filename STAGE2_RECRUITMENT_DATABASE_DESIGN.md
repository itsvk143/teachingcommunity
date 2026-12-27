# STAGE 2: RECRUITMENT ENGINE — DATABASE DESIGN (R0)

**Baseline Commit:** `75b6cf2` | **Constraint:** Strictly non-destructive, additive schema extensions & new collections; ZERO production migrations or drops without explicit approval.

---

## 1. Design Principles

1. **Reuse Canonical Profiles & Organizations:** Extend existing `Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `Vacancy`, `Application`, and `Message` schemas with backward-compatible optional fields and safe defaults so all existing `195+` teachers, `15+` coachings, `16+` vacancies, and historical records continue working cleanly.
2. **Avoid Duplicate Candidate/Job Identities:** Do NOT create a separate `CandidateProfile` collection duplicating `Teacher` / `NonTeacher` or a separate `JobPosting` collection duplicating `Vacancy`.
3. **Isolate Multi-Recruiter Orgs & High-Volume Sub-Resources:** Introduce focused normalized collections (`CandidateResume`, `OrganizationMember`, `SavedCandidate`, `SavedJob`, `SavedSearch`, `Interview`, `RecruitmentNote`, `Notification`, `RecruitmentAuditLog`) instead of bloating existing documents toward the 16 MB BSON cap.
4. **Canonical Identity & Normalization:** Standardize email references as `lowercase, trim` and store canonical `userId` (`ObjectId` ref `User`) wherever possible while preserving email fallback for legacy records.

---

## 2. Additive Extensions to Existing Collections

### 2.1 `Teacher` (`src/model/Teacher.ts`) & `NonTeacher` (`src/model/NonTeacher.ts`)
Additive optional fields (existing documents remain valid unchanged):
- `userId`: `{ type: Schema.Types.ObjectId, ref: 'User', index: true }` (optional backfill via lazy sync on authenticated edit)
- `headline`: `{ type: String, trim: true, maxlength: 160 }`
- `languages`: `{ type: [String], default: [] }` (already exists on `NonTeacher`)
- `preferredLocations`: `{ type: [String], default: [] }` (complementing `preferedState`)
- `candidateCategories`: `{ type: [String], default: [] }` (controlled roles: `School Teacher`, `PGT`, `TGT`, `PRT`, `Pre-primary Teacher`, `Coaching Faculty`, `NEET Faculty`, `JEE Faculty`, `College Lecturer`, `Professor`, `Academic Coordinator`, `Principal`, `Vice Principal`, `Counselor`, `Librarian`, `Lab Assistant`, `Accountant`, `Office Administrator`, `Receptionist`, `IT Staff`, etc.)
- `classesTaught`: `{ type: [String], default: [] }` (`Nursery`, `KG`, `Class 1`..`Class 12`, `UG`, `PG`)
- `boards`: `{ type: [String], default: [] }` (`CBSE`, `ICSE`, `ISC`, `State Board`, `IB`, `Cambridge`, `Other`)
- `certifications`: `{ type: [String], default: [] }` (`B.Ed`, `M.Ed`, `CTET`, `State TET`, `NET`, `PhD`, etc. — note `NonTeacher` already has `certifications`)
- `workExperience` *(on `Teacher`, aligning with `NonTeacher`)*:
  ```ts
  [{
    organization: String,
    designation: String,
    startDate: Date,
    endDate: Date,
    isCurrent: Boolean,
    responsibilities: String,
    subjectsTaught: [String],
    classesHandled: [String],
    achievements: String,
  }]
  ```
- `jobPreferences`:
  ```ts
  {
    desiredDesignation: String,
    preferredWorkLocations: [String],
    expectedSalaryMin: Number,
    expectedSalaryMax: Number,
    minimumAcceptableSalary: Number,
    employmentTypes: [String], // ['Full-time', 'Part-time', 'Contract', 'Permanent']
    workModes: [String],       // ['Online', 'Offline', 'Hybrid']
    availabilityStatus: { type: String, enum: ['IMMEDIATE', 'NOTICE_PERIOD', 'NOT_LOOKING'], default: 'IMMEDIATE' },
    noticePeriodDays: Number,
    willingToRelocate: Boolean,
  }
  ```
- `privacySettings`:
  ```ts
  {
    profileVisibility: { type: String, enum: ['public', 'recruiters_only', 'private'], default: 'public' },
    resumeVisibility: { type: String, enum: ['public', 'hr_only', 'applicants_only', 'private'], default: 'hr_only' },
    hideCurrentEmployer: { type: Boolean, default: false },
    allowRecruiterMessages: { type: Boolean, default: true },
    jobAlertConsent: { type: Boolean, default: true },
  }
  ```
- `activeResumeId`: `{ type: Schema.Types.ObjectId, ref: 'CandidateResume' }`
- `profileCompleteness`: `{ type: Number, default: 0, min: 0, max: 100 }`
- `lastProfileUpdatedAt`: `{ type: Date }`
- **New Additive Indexes (`Teacher` & `NonTeacher`):**
  - `{ city: 1, state: 1 }`
  - `{ categories: 1, experienceYears: -1 }` *(or numeric normalized `experienceYears` field populated alongside string `experience`)*
  - `{ subject: 1 }` (`Teacher`) / `{ jobRole: 1 }` (`NonTeacher`)
  - `{ exams: 1, boards: 1 }` (`Teacher`)
  - `{ 'jobPreferences.availabilityStatus': 1, 'jobPreferences.workModes': 1 }`
  - Text index across `name`, `headline`, `about` / `careerObjective`, `subject` / `jobRole`, `city`, `state`, `currentInstitute` (for keyword search; gated with `escapeRegex` fallback and query projection).

### 2.2 `Vacancy` (`src/model/Vacancy.ts`)
Additive optional fields preserving legacy `isApproved` and `salaryMin`/`salaryMax`/`salary`:
- `organizationType`: `{ type: String, enum: ['coaching', 'school', 'consultant', 'admin'], index: true }`
- `organizationId`: `{ type: Schema.Types.ObjectId, index: true }` (points to owned `Coaching`, `School`, or `Consultant`)
- `status`: `{ type: String, enum: ['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'PAUSED', 'CLOSED', 'EXPIRED', 'ARCHIVED'], default: 'PUBLISHED', index: true }` *(defaults `'PUBLISHED'` when `isApproved: true`, computed cleanly in query filters for legacy docs)*
- `department`: `{ type: String, trim: true }`
- `designation`: `{ type: String, trim: true }`
- `classesTaught`: `{ type: [String], default: [] }`
- `boards`: `{ type: [String], default: [] }`
- `workMode`: `{ type: String, enum: ['Offline', 'Online', 'Hybrid'], default: 'Offline' }`
- `responsibilities`: `{ type: String, trim: true }`
- `requiredQualifications`: `{ type: [String], default: [] }`
- `preferredSkills`: `{ type: [String], default: [] }`
- `requiredDocuments`: `{ type: [String], default: [] }`
- `applicationQuestions`: `[{ question: String, required: Boolean }]`
- `applicationDeadline`: `{ type: Date, index: true }`
- `experienceMinYears`: `{ type: Number, min: 0 }`
- `experienceMaxYears`: `{ type: Number, min: 0 }`
- `salaryMinNumeric`: `{ type: Number, min: 0 }`
- `salaryMaxNumeric`: `{ type: Number, min: 0 }`
- **New Additive Indexes (`Vacancy`):**
  - `{ isApproved: 1, status: 1, createdAt: -1 }`
  - `{ organizationId: 1, status: 1, createdAt: -1 }`
  - `{ postedBy: 1, createdAt: -1 }`
  - `{ vacancyCategory: 1, city: 1, state: 1, jobType: 1 }`

### 2.3 `Application` (`src/model/Application.ts`)
Preserve `{ vacancyId: 1, userId: 1 }` unique index! Additive fields:
- `candidateType`: `{ type: String, enum: ['teacher', 'non-teacher', 'unknown'], default: 'teacher' }`
- `candidateProfileId`: `{ type: Schema.Types.ObjectId }`
- `organizationId`: `{ type: Schema.Types.ObjectId, index: true }` (denormalized from `Vacancy` for fast organization isolation queries)
- `status`:
  ```ts
  {
    type: String,
    enum: [
      'APPLIED', 'UNDER_REVIEW', 'SHORTLISTED',
      'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED',
      'SELECTED', 'OFFER_SENT', 'HIRED',
      'REJECTED', 'WITHDRAWN',
    ],
    default: 'APPLIED',
    index: true,
  }
  ```
- `statusHistory`:
  ```ts
  [{
    previousStatus: String,
    newStatus: String,
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: String,
    reason: String,
    changedAt: { type: Date, default: Date.now },
  }]
  ```
- `resumeId`: `{ type: Schema.Types.ObjectId, ref: 'CandidateResume' }`
- `answers`: `[{ question: String, answer: String }]`
- `coverNote`: `{ type: String, maxlength: 2000 }`
- `consentSharedAt`: `{ type: Date, default: Date.now }` *(explicit record of candidate sharing contact/resume with the hiring organization)*
- **New Additive Index (`Application`):**
  - `{ vacancyId: 1, status: 1, createdAt: -1 }`
  - `{ organizationId: 1, status: 1, createdAt: -1 }`

---

## 3. New Normalized Collections (Stage 2)

| Collection | Key Fields | Constraints & Indexes | Purpose |
|---|---|---|---|
| **`CandidateResume`** | `userId`, `profileType` (`teacher`/`non-teacher`), `profileId`, `fileName`, `mimeType`, `fileSize`, `storageProvider` (`vercel_blob`/`s3`/`local`), `storageKey`, `sha256`, `extractedText`, `isParsedVerified` (`false`), `version`, `isActive`, `isDeleted`, `deletedAt`, `retentionUntil` | `{ userId: 1, isActive: 1 }`, `{ userId: 1, version: -1 }`, text index on `extractedText` (if non-empty) | Versioned secure PDF storage metadata (no raw PDF binary in MongoDB), retention deletion, employer authorized download & resume search. |
| **`OrganizationMember`** | `organizationType` (`coaching`/`school`/`consultant`), `organizationId`, `userId`, `invitedEmail`, `role` (`OWNER`/`ADMIN`/`HR_MANAGER`/`RECRUITER`/`INTERVIEWER`/`VIEWER`), `status` (`ACTIVE`/`INVITED`/`REVOKED`), `invitedBy`, `acceptedAt`, `revokedAt` | Unique `{ organizationId: 1, userId: 1 }` (partial `userId` exists), `{ userId: 1, status: 1 }`, `{ invitedEmail: 1, status: 1 }` | Multi-user organization recruitment isolation and immediate permission revocation. |
| **`RecruitmentNote`** | `organizationId`, `vacancyId`, `applicationId`, `candidateUserId`, `authorId`, `note`, `isPrivateToOrg` (`true`) | `{ applicationId: 1, createdAt: -1 }`, `{ organizationId: 1, candidateUserId: 1 }` | Private internal HR/interviewer notes strictly isolated from candidates and other orgs. |
| **`SavedJob`** | `userId`, `vacancyId`, `createdAt` | Unique `{ userId: 1, vacancyId: 1 }` | Candidate saved vacancies list. |
| **`SavedCandidate`** | `organizationId`, `savedByUserId`, `candidateType`, `candidateProfileId`, `candidateUserId`, `folder`, `tags[]`, `createdAt` | Unique `{ organizationId: 1, candidateProfileId: 1 }` | Recruiter saved candidates per organization. |
| **`SavedSearch`** | `organizationId`, `createdByUserId`, `name`, `candidateType`, `filters` (Mixed), `alertEnabled`, `lastRunAt`, `createdAt` | `{ organizationId: 1, createdByUserId: 1, createdAt: -1 }` | Saved recruiter searches & new-candidate alert tracking. |
| **`Interview`** | `organizationId`, `vacancyId`, `applicationId`, `candidateUserId`, `scheduledByUserId`, `interviewerIds[]`, `scheduledAt`, `durationMinutes`, `timezone`, `mode` (`IN_PERSON`/`VIDEO`/`TELEPHONE`/`DEMO_CLASS`), `venue`, `meetingUrl`, `status` (`SCHEDULED`/`CONFIRMED`/`RESCHEDULED`/`CANCELLED`/`COMPLETED`), `candidateResponse` (`PENDING`/`ACCEPTED`/`DECLINED`/`RESCHEDULE_REQUESTED`), `feedback[]` (private `{ interviewerId, rating, recommendation, comments, submittedAt }`), `decision` | `{ applicationId: 1, scheduledAt: -1 }`, `{ organizationId: 1, scheduledAt: 1 }`, `{ candidateUserId: 1, scheduledAt: 1 }` | Full interview scheduling, RSVP, rescheduling, and private interviewer feedback. |
| **`Notification`** | `userId`, `type`, `title`, `message`, `link`, `metadata`, `read`, `dedupeKey`, `createdAt` | `{ userId: 1, read: 1, createdAt: -1 }`, sparse unique `{ dedupeKey: 1 }` | Deduplicated in-app alerts integrated with email preferences. |
| **`RecruitmentAuditLog`** | `actorId`, `actorRole`, `organizationId`, `action`, `resourceType`, `resourceId`, `targetUserId`, `metadata`, `ip`, `createdAt` | `{ organizationId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`, `{ targetUserId: 1, createdAt: -1 }` | Sensitive access audit trail (resume downloads, HR contact views, ATS changes, team role changes). |

---

## 4. Non-Destructive Migration & Rollback Strategy

1. **Pre-Migration Check:** All new schema fields in `Teacher`, `NonTeacher`, `Vacancy`, and `Application` are optional or carry safe backward-compatible defaults (`status: 'PUBLISHED'` inferred cleanly in code when `status` is unset and `isApproved === true`). No production documents need immediate destructive rewrites.
2. **One-Time Additive Backfill (Executed Only After Explicit Approval in Staging First):**
   - For each `Coaching`, `School`, and `Consultant` with a valid `owner_user_id`, upsert an `ACTIVE` `OWNER` record in `OrganizationMember`.
   - For each `Teacher` / `NonTeacher` matching a `User` by normalized email, optionally populate `userId` and compute initial `profileCompleteness`.
   - Mirror `Vacancy.organizationId` where `postedBy` uniquely maps to an owned org.
3. **Rollback Plan:** Because no existing fields are dropped or renamed, rolling back the Stage 2 release simply reverts application code to commit `75b6cf2` (deployment `8817869403` / `6vPn3QzHNjBJ7UGFDDyC2B739Reb`); existing Stage 1 schemas remain 100% compatible with Stage 1 code.
