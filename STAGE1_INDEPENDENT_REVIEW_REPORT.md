# Stage 1 Independent Code Review & Pre-Commit Verification Report

**Project:** TeachingCommunity (`/Users/laxmikumari/Desktop/web/teachingcommunity`)  
**Review Date:** December 24, 2026  
**Final Conclusion:** **`NOT READY FOR COMMIT`**  
*(Due to 4 verified **`FIX REQUIRED`** defects uncovered during independent code review — 2 causing broken masked DOB rendering `"NaN/NaN/XXXX"` / legacy coaching fallback gaps, 1 causing HTTP 500 CastError on malformed `replyToMessageId`, plus minor UI/query defects listed below. Zero production files, DB records, `.env`, or Git commits/branches were altered during this review.)*

---

## 1. Git State & Secret Audit — **PASS**

| Check | Observed Result | Classification |
|---|---|---|
| Branches & Backup Preservation | `main` at `2b11fe4`, `backup/pre-remediation` at `9ac7d57`, `verify/staging-checkpoint` at `2b11fe4`. Zero commits/pushes/merges/deletions. | **PASS** |
| Modified / Created File Scope | `64` modified tracked files + `11` new Stage 1 code/test files + Markdown audit/Stage 1 reports + pre-existing `GIT_PUSH_AUDIT_REPORT.md`. Zero unexpected build artifacts or dropped code from prior dashboard/carousel work. | **PASS** |
| Accidental Secrets Scan | Scanned full `git diff` for MongoDB URIs, `NEXTAUTH_SECRET`, `EMAIL_PASS`, `GOOGLE_CLIENT_SECRET`, Stripe keys, and hardcoded passwords — `0` hits (`NO_SECRETS_IN_DIFF`). | **PASS** |

---

## 2. Independent Privacy & Alternate Endpoint Review

| Area Reviewed | Findings & Verification Evidence | Classification |
|---|---|---|
| `src/lib/privacy.ts` (`getViewerAccess`, role/org auth) | Verifies DB suspension via `checkUserSuspension()` and checks DB org ownership (`is_approved: { $ne: false }`) for `coaching`/`school`/`consultant` roles. Suspended/unapproved orgs denied `hr_only` contacts (`403` / stripped). | **PASS** |
| Teacher & Non-Teacher List & Detail APIs/SSR | Public list responses (`/api/teachers`, `/api/non-teachers`, `/teacherspublic`, `/nonteacherspublic`) omit `email`, `phone`, `whatsapp`, `dob`, `maritalStatus`, `ctc`, `resumeLink`, `currentEmployeeCode`, `previousEmployeeCodes`. Single-record detail APIs/SSR enforce `contactVisibility === 'hr_only'` server-side and strip `ctc` & employee codes from public callers. `?email=` lookup rejects non-owner/non-admin callers (`403`). | **PASS** |
| **DOB `mask_year` UI Rendering Bug** | `privacy.ts:233,283` replaces `dob` with `"DD/MM/XXXX"` string (e.g. `"15/05/XXXX"`). However, [TeacherProfileView.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/components/TeacherProfileView.jsx#L104-L112) and [NonTeacherProfileView.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/components/NonTeacherProfileView.jsx#L299-L303) pass `dob` directly to `new Date(dob)` when `dobVisibility === 'mask_year'`, producing **`Invalid Date` -> `"NaN/NaN/XXXX"`** in the UI for anonymous visitors. | **FIX REQUIRED** |
| **Coaching Legacy Field Sanitization Gap** | `sanitizeCoachingRecord()` ([privacy.ts](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/lib/privacy.ts#L288-L315)) normalizes `logo_url` and deletes `contact_person_name`, `email`, `phone_primary`, `whatsapp_number` on `hr_only` institutes, **but does not delete or normalize legacy fields `logoUrl` and `ownerName`**, which [coaching/[id]/page.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/coaching/%5Bid%5D/page.jsx#L167) and [CoachingClient.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/coaching/CoachingClient.jsx#L253) still fall back to reading. | **FIX REQUIRED** |
| Home Tuition, Parent & Student Privacy | `/api/parents` & `/api/students` enforce `requireAuth`, `isOwnerOrAdmin`, and IP rate limits. `/api/hometuition` & `[id]` strip `userEmail`, NEVER expose Student phone numbers to third parties, mask Parent phone numbers unless `allowDirectContact: true` consent + authenticated educator, and provide server-side [enquire/route.ts](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/api/hometuition/%5Bid%5D/enquire/route.ts). *(Note: `hometuition/[id]/edit` UI lacks the `contactPreference` toggle present on `hometuition/new`, though `PUT` allowlist supports it safely.)* | **PASS** *(minor UI parity note)* |
| Messaging API (`POST /api/messages`) | Supports `receiverId` + `receiverType` server lookup so `hr_only` emails stay off the client. **HOWEVER**, [api/messages/route.ts](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/api/messages/route.ts#L113-L119) (a) calls `Message.findById(replyToMessageId)` without `isValidObjectId` (malformed ID throws `CastError` -> HTTP `500`), and (b) compares `originalMessage.receiverEmail === email` case-sensitively instead of `normalizedUserEmail`. | **FIX REQUIRED** |
| Alternate Endpoint `/api/teachers/lookup` & Single Vacancy | `/api/teachers/lookup` projects safe public summary fields (`name`, `subject`, `experience`, `_id`, `unique_id`, `photo_url` — `photo_url` not passed through `normalizeImageUrl`, non-PII). `GET /api/vacancies/[id]` hides unapproved drafts (`isApproved: false` -> `404`). | **PASS** |
| `DELETE` Handlers Suspension Check | `DELETE` handlers on `[id]` routes call `requireAuth()` (without explicit `{ checkSuspension: true }`), though NextAuth `jwt`/`session` callbacks already set `token.suspended` and return `null` from `getServerSession` when suspended ([auth.js](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/lib/auth.js#L140-L163)). | **PASS** |

---

## 3. Database Compatibility & Integrity Review — **PASS**

| Model / Query | Findings & Verification Evidence | Classification |
|---|---|---|
| `HomeTuition.ts` | New `allowDirectContact` (`Boolean`, default `false`) & `contactPreference` (`'in_app' \| 'phone' \| 'both'`, default `'in_app'`) are purely optional/additive; legacy documents safely default to private `in_app`. TTL index untouched. | **PASS** |
| `Coaching.ts` | Added `platform_reviews_count` (`default: 0`) matching `School.ts`. Review `POST`/`PATCH`/`DELETE` recalculate both `platform_rating` & `platform_reviews_count` cleanly. Legacy Coaching docs with pre-existing reviews show `0` count until next review mutation (safe without production migration). | **PASS** |
| `Discussion.ts` | Expanded enum (`19` categories from `DISCUSSION_CATEGORIES`) includes legacy `"Home Tuition"` & `"Other"`, ensuring zero validation breakage on historical records. *(Future optimization: add `{ category: 1, createdAt: -1 }` compound index in Stage 2.)* | **PASS** |
| `ContactMessage.ts` | Additive new collection `{ name, email, subject, message, status }` with `timestamps: true`. | **PASS** |
| Full-Table Memory Scans Removed | Replaced `Teacher.find({}).lean()` (`teacherspublic/[id]`) & `School.find({}).lean()` (`schools/[id]`) with indexed `_id` / `slug` / `unique_id` queries. | **PASS** |

---

## 4. Recruitment, Discussion & Coaching Reviews Verification — **PASS**

- **Employer Applicant Tracking:** Owner (`postedBy`), verified organization owner (`Coaching`/`School`/`Consultant` matching owner/email + approved), HR, and Admin can load `/vacancies/[id]/applicants`; unrelated Coaching B returns `403`, invalid ObjectId returns `400`, suspended users rejected (`403`), and both **Teacher** and **Non-Teacher** profiles hydrate safely.
- **Discussion Security:** All 19 UI/API categories validate against schema; invalid categories return `400`; `role === 'user'` and cross-role `POST`, `reply`, `vote`, and `reply/.../vote` requests return `403`; suspended users are blocked (`403`).
- **Parent/Student Multi-Profile Queries:** Fixed `{ userEmail }` queries in `can-message`, `messages`, and `teacherspublic/[id]`.

---

## 5. Additional Code, Regression & Test Suite Audit

| Item | Finding | Classification |
|---|---|---|
| **Filter Reset & Query Encoding Regressions** | (1) [TeachersPublicClient.jsx](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/teacherspublic/TeachersPublicClient.jsx#L410) "Clear all filters" resets `{ search, subject, experience, state, city, exam }` without resetting `category: ''`. (2) [parents/dashboard](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/parents/dashboard/page.jsx#L34) and [students/dashboard](file:///Users/laxmikumari/Desktop/web/teachingcommunity/src/app/students/dashboard/page.jsx#L24) interpolate unencoded `session.user.email` into `/api/hometuition?email=...` (emails with `+` break query matching). | **FIX REQUIRED** *(low/medium UX)* |
| **Test Suite Quality Review** | `tests/security.test.mjs` and `tests/stage1-regression.test.mjs` (`15/15` pass alongside `runtime-security.test.mjs`) rely on **static file-content regex checks** rather than executing routes directly. Actual runtime/behavioral proof rests on `stage1_staging_verify.mjs` (`20/20` real HTTP + `MongoMemoryServer` + Chromium checks), **though** `stage1_staging_verify.mjs` asserted `"15/05/XXXX"` on the JSON API rather than the rendered DOM text of `TeacherProfileView` (which is how the `"NaN/NaN/XXXX"` client-side bug escaped detection!). | **PASS** *(gap documented above)* |
| **Rate-Limit Storage & SMTP** | In-memory rate limits reset per serverless instance; production Gmail SMTP dispatch (`src/lib/email.ts`) requires live credentials and was not tested against production. | **NOT VERIFIED** *(live SMTP / serverless rate limit)* |

---

## 6. Final Verification Command Results (Run Cleanly on Untouched Working Tree)

- `npm run lint`: **PASS** (`0` errors, `0` warnings)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run build`: **PASS** (`67/67` routes, Edge Middleware `55.1 kB`, `/vacancies/[id]/applicants` `4.54 kB`)
- `node --test tests/security.test.mjs tests/runtime-security.test.mjs tests/stage1-regression.test.mjs`: **PASS** (`15/15`)
- Prior Stage 1 Staging E2E Evidence (`stage1_staging_verify.mjs`): **`20/20` PASS** (`0` console/page/server errors across 5 viewports) — matches current source tree (zero source edits made since that run), with the DOM `mask_year` gap noted in Section 2.

---

## 7. Actionable Fix List Before Commit (`4` Items)

1. **`TeacherProfileView.jsx` & `NonTeacherProfileView.jsx`:** Handle pre-masked `"DD/MM/XXXX"` strings in `formatDob` / DOB render without passing them to `new Date(...)` (`if (typeof dob === 'string' && dob.includes('XXXX')) return dob;`), avoiding `"NaN/NaN/XXXX"`.
2. **`src/lib/privacy.ts` (`sanitizeCoachingRecord`):** Strip legacy `ownerName` when `!canViewContact` and delete/normalize legacy `logoUrl` alongside `logo_url`.
3. **`src/app/api/messages/route.ts`:** Validate `isValidObjectId(replyToMessageId)` (`400` on invalid ID) and compare `originalMessage.receiverEmail?.trim().toLowerCase() === normalizedUserEmail`.
4. **`TeachersPublicClient.jsx` & `parents/students` dashboards:** Include `category: ''` in Clear Filters reset, and wrap `session.user.email` with `encodeURIComponent(...)` in `parents/dashboard` & `students/dashboard` fetches; add explicit Playwright DOM assertion verifying masked DOB never prints `NaN`.

**Recommendation:** **`NOT READY FOR COMMIT`** — resolve the 4 targeted `FIX REQUIRED` items above, re-run verification including a DOM check for masked DOB, and then Stage 1 will be clean to commit.
