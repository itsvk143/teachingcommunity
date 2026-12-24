# TeachingCommunity — Stakeholder & Role Architecture Audit

This audit maps all roles present in `src/model/User.js` against actual registration flows, middleware rules, page gates, and API route permissions.

---

## 1. Stakeholder Roles Defined in Database Schema

File: `src/model/User.js` (`role` enum):
`["user", "admin", "hr", "coaching", "consultant", "teacher", "non-teacher", "school", "parent", "student"]` (default: `"user"`).

Note: **There is no dedicated `"tutor"` role.** Home tuition relies on existing stakeholder profiles posting requirements on `/hometuition`, while parents/students discover tutors only indirectly through the Teacher/Coaching directories or Home Tuition posts.

---

## 2. Role Lifecycle & Assignment Mechanics

1. **Account Creation (`POST /api/signup`, Google OAuth in `src/lib/auth.js`):** Every new user starts with `role: "user"`.
2. **Profile Registration (`/register` → role-specific form):**
   - Creating a Teacher (`POST /api/teachers`), Non-Teacher (`POST /api/non-teachers`), Coaching (`POST /api/coaching`), School (`POST /api/schools`), Consultant (`POST /api/consultants`), Parent (`POST /api/parents`), or Student (`POST /api/students`) profile calls `upgradeUserRoleSafely(userId, targetRole)` (`src/lib/security.ts`).
   - `upgradeUserRoleSafely` upgrades `User.role` **only if current `user.role === 'user'`**, preventing downgrades of `admin`, `hr`, or overwriting an already-claimed specialty role.
3. **Session Synchronization (`POST /api/user/sync-role`):** Allows a `"user"` whose JWT/DB didn't upgrade to sync to their first found profile in priority order: `consultant` > `coaching` > `school` > `teacher` > `non-teacher` > `parent` > `student`.
4. **Core Multi-Role Bottleneck:** Because `User.role` is a **single string** (not an array `roles: []` or workspace membership), if one person legitimately acts as **both** a `Teacher` and a `Coaching` owner or `Parent`, only their first specialized role is stored on `session.user.role`:
   - `api/vacancies/route.ts` and `api/messages/route.ts` + `api/user/can-message/route.ts` attempt fallback DB existence checks (`Coaching.exists`, `School.exists`, `Consultant.exists`).
   - However, **`api/user/can-message/route.ts:28-29`** queries `ParentProfile.exists({ email })` and `StudentProfile.exists({ email })` instead of `{ userEmail }`, breaking multi-profile messaging fallback for Parent/Student users holding another primary role!
   - Meanwhile `discussion` category permissions (`src/app/discussion/page.jsx`, `api/discussions/route.ts`) look **strictly** at `session.user.role` (no multi-profile check).
   - `vacancies/page.jsx` frontend SSR only checks `session.user.role` and `Coaching`/`School`/`Consultant` existence is NOT checked in `vacancies/page.jsx` SSR (unlike `POST /api/vacancies`), meaning a `teacher` who also owns a `coaching` institute passes SSR (`teacher` is allowed to view jobs), whereas a `parent` who also owns a `coaching` institute is **blocked** on `/vacancies` UI!

---

## 3. Stakeholder Journey & Permission Evidence

| Stakeholder Role | Onboarding Flow | Primary Profile Model & Owner Key | Dedicated Dashboard? | Key Capabilities | Access Restrictions / Gaps |
|---|---|---|---|---|---|
| **`user` (Unassigned)** | `/signup` or Google OAuth | None (`User` only) | `/dashboard` (shows Create Profile CTAs) | Browse public Teacher/School/Coaching/Consultant/HomeTuition directories | **Blocked** from `/vacancies` SSR, `/vacancies/[id]`, `/discussion`, `POST /api/hometuition`, `POST /api/messages` |
| **`teacher`** | `/teachersadmin/new` | `Teacher` (linked by `email`, **no `owner_user_id`**) | `/dashboard` | View/apply to approved vacancies (`/vacancies`); reply to received messages; post General/Teacher/NEET-JEE/Board/Foundation/PSC/Banking discussions; post `HomeTuition`; leave `staff` category reviews | **Cannot initiate** direct messages to institutes unless owning Coaching/School/Consultant/Parent/Student; cannot view own vacancy applicants in non-admin UI |
| **`non-teacher`** | `/nonteachersadmin/new` | `NonTeacher` (linked by `email`, **no `owner_user_id`**) | `/dashboard` | View/apply to vacancies; `Non-Teacher` + `General` discussions; reply to messages; post `HomeTuition`; leave `staff` reviews | `api/vacancies/[id]/applicants` only hydrates `Teacher` profile—**ignores `NonTeacher` profile** when viewing applicants! |
| **`coaching`** | `/coaching/register` | `Coaching` (`owner_user_id` string + `email`) | `/dashboard` | Publish auto-approved vacancies (`POST /api/vacancies`); initiate messages (`POST /api/messages`); reply to reviews (`PATCH /api/coaching/[id]/review`); Coaching + exam discussions | Dashboard "Applicants" button (`dashboard/page.js:687`) links to broken `/jobs/[id]/applicants`; coaching review ratings don't update `platform_rating` on schema |
| **`school`** | `/schools/register` | `School` (`owner_user_id` string + `email`) | `/dashboard` | Publish auto-approved vacancies; initiate messages; reply to school reviews; `School` + `General` discussions | Same broken `/jobs/[id]/applicants` link from `/dashboard`; no ATS candidate pipeline |
| **`consultant`** | `/consultants/register` | `Consultant` (`owner_user_id` ObjectId + `email`) | `/dashboard` | Publish auto-approved vacancies; initiate messages; `Consultant` + `General` discussions | Minimal profile schema (no industry specializations, placements count, or client list); discussion `Consultant` category fails `Discussion.ts` enum |
| **`parent`** | `/parents/register` | `ParentProfile` (`userEmail`) | `/parents/dashboard` + `/dashboard` | Manage children details (`age`, `classGrade`, `school`, `gender`); post/edit/delete `HomeTuition` requests; initiate messages | **Blocked** from viewing `/vacancies` & `/vacancies/[id]` UI; posting `Parents` discussion fails `Discussion.ts` enum |
| **`student`** | `/students/register` | `StudentProfile` (`userEmail`) | `/students/dashboard` + `/dashboard` | Maintain student academic/goal profile; post/edit/delete `HomeTuition` requests; initiate messages | **Blocked** from viewing `/vacancies` & `/vacancies/[id]` UI; posting `Student`/`NEET`/`JEE`/`BOARD` discussions fails `Discussion.ts` enum |
| **`hr`** | Assigned manually in DB | None required | `/dashboard` | View/post auto-approved vacancies; view `/api/vacancies/[id]/applicants`; initiate messages; view `hr_only` contacts | Excluded from `/admin` dashboard (middleware enforces `role === 'admin'`); no HR-specific portal page |
| **`admin`** | Assigned manually in DB (`admin/login`) | None required | `/admin` + `/dashboard` | Full CRUD/verification/approval across Teachers, Non-Teachers, Vacancies, Coaching, Consultants, Schools, Parents, Students, Home Tuition, Global Messages, Discussions, User Suspension | Missing dedicated user management table page under `/admin/users` (suspension API only invoked from `discussion/[id]`); `/admin` stats cover 6 of 10+ models |

---

## 4. Verified Role-Permission Matrix

Legend: `YES` = Implemented & enforced | `PARTIAL` = Partially works or broken edge case | `NO` = Denied / Absent

| Feature | `user` | `teacher` | `non-teacher` | `coaching` | `school` | `consultant` | `parent` | `student` | `hr` | `admin` | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Professional / Stakeholder Profile | NO | YES | YES | YES | YES | YES | YES | YES | NO | Optional | `api/teachers`, `coaching`, `schools`, `consultants`, `parents`, `students` |
| Browse Public Directories (Teacher/School/Coaching/Consultant) | YES | YES | YES | YES | YES | YES | YES | YES | YES | YES | Public App Router pages & `GET` APIs |
| View Vacancy Board UI (`/vacancies`) | **NO** | YES | YES | YES | YES | YES | **NO** | **NO** | YES | YES | `src/app/vacancies/page.jsx`, `[id]/page.jsx` |
| Publish Vacancy (`POST /api/vacancies`) | NO | NO | NO | YES | YES | YES | NO | NO | YES | YES | `src/app/api/vacancies/route.ts` |
| Apply for Vacancy (`POST /api/applications`) | NO (UI blocked) | PARTIAL (UI opens but no CV upload) | PARTIAL | YES (can call) | YES | YES | NO (UI blocked) | NO (UI blocked) | YES | YES | `src/app/api/applications/route.ts` |
| Manage Applicants (Non-Admin UI) | NO | NO | NO | **BROKEN (404)** | **BROKEN (404)** | **BROKEN (404)** | NO | NO | **BROKEN (404)** | Admin UI works | `dashboard/page.js:687` links to missing `/jobs/[id]/applicants` |
| Search Candidates (UI Filters) | YES (Teachers/Staff public) | YES | YES | YES | YES | YES | YES | YES | YES | YES | `TeachersPublicClient`, `NonTeachersClient` (client-side only) |
| Post Home Tuition Requirement | NO | YES (if profile exists) | YES | YES | YES | YES | YES | YES | NO (unless profile) | NO (unless profile) | `api/hometuition/route.ts` |
| Find / Register Dedicated Tutors | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | No Tutor profile model/directory exists |
| Read Discussion Feed (`/discussion`) | **NO** | YES (scoped) | YES (scoped) | YES (scoped) | YES (scoped) | YES (scoped) | YES (scoped) | YES (scoped) | `General` only | YES (all) | `discussion/page.jsx`, `api/discussions/route.ts` |
| Post Discussion (`General` vs Role Category) | `General` API possible if auth | `General`/`Teacher` work; `NEET/JEE` **BROKEN** | YES (`Non-Teacher`) | `Coaching` works; `NEET/JEE` **BROKEN** | YES (`School`) | **BROKEN** (`Consultant` not in enum) | **BROKEN** (`Parents` not in enum) | **BROKEN** (`Student`/exam not in enum) | `General` | `Teacher`/`School`/etc.; new enums fail | `Discussion.ts:48` enum mismatch |
| Initiate Direct Message (`POST /api/messages`) | NO | NO (reply only, unless multi-profile) | NO (reply only) | YES | YES | YES | PARTIAL (`can-message` query bug) | PARTIAL (`can-message` query bug) | YES | YES | `api/messages/route.ts`, `api/user/can-message/route.ts` |
| Reply to Received Message | YES | YES | YES | YES | YES | YES | YES | YES | YES | YES | `api/messages/route.ts` (`replyToMessageId`) |
| Submit Reviews (Coaching / School) | YES | YES (`staff`) | YES (`staff`) | YES (`general`) | YES (`general`) | YES (`general`) | YES (`general`) | YES (`general`) | YES (`general`) | YES (`general`) | `ReviewSection.jsx`, `api/coaching/[id]/review`, `api/schools/[id]/review` |
| View `hr_only` Contact Info (`Coaching`) | NO | NO | NO | Owner only | Owner/coaching UI | NO | NO | NO | Coaching `[id]` SSR allows HR; `TeacherProfileView` relies on UI prop | YES | `coaching/[id]/page.jsx` vs public JSON APIs exposing raw data |
| Admin Dashboard & Moderation | NO | NO | NO | NO | NO | NO | NO | NO | NO | YES | `src/middleware.ts`, `src/app/admin/**` |
