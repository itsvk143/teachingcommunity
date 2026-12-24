# TeachingCommunity — Naukri.com (Recruitment & ATS) Feature Gap Analysis

This audit evaluates the recruitment, job discovery, and employer workflows across `vacancies`, `applications`, `teacherspublic`, `nonteacherspublic`, `dashboard`, `admin/vacancies`, and `lib/email.ts`.

---

## 1. Job Seeker Capabilities

| Capability | Status | Codebase Evidence | Concrete Findings & Gaps |
|---|---|---|---|
| **Professional Resume** | **PARTIALLY IMPLEMENTED** | `Teacher.ts`, `NonTeacher.ts` (`resumeLink`) | Only accepts an external URL string (e.g. Google Drive link). No PDF/DOCX upload, cloud storage, file preview, or automated resume builder/download. |
| **Profile Completeness** | **IMPLEMENTED** | `src/app/dashboard/page.js` (`calculateCompletion`) | Calculates completion percentage per profile (`Teacher`, `NonTeacher`, `Coaching`, `School`, `Consultant`, `Parent`, `Student`) and displays progress meter on `/dashboard`. |
| **Job Preferences** | **PARTIALLY IMPLEMENTED** | `Teacher.ts` (`designation`, `subject`, `exams`, `preferedState`), `NonTeacher.ts` (`jobRole`, `preferedState`) | Captured on profiles, **but not actively matched or used to personalize `/vacancies`**. |
| **Salary Expectations** | **PARTIALLY IMPLEMENTED** | `Teacher.ts` (`ctc`), `NonTeacher.ts` (`ctc`) | Stores current CTC string only; no expected CTC range or notice period field. |
| **Preferred Location** | **IMPLEMENTED** | `Teacher.ts` (`preferedState`, `city`, `state`), `NonTeacher.ts` (`preferedState`) | Multi-state preference selector exists in onboarding/edit forms (`MultiSelect`). |
| **Experience** | **PARTIALLY IMPLEMENTED** | `Teacher.ts` (`experience`, `currentInstitute`, `previousInstitutes`), `NonTeacher.ts` (`experience`, `workExperience[]`) | `Teacher` experience is mostly a single text string; `NonTeacher` supports structured work history. |
| **Skills** | **PARTIALLY IMPLEMENTED** | `NonTeacher.ts` (`technicalSkills`, `keySkills`), `Teacher.ts` (`subject`, `exams`, `categories`) | No standardized taxonomy linking Vacancy `requirements[].subject` / `exam` to candidate tags cleanly. |
| **Job Search** | **PARTIALLY IMPLEMENTED** | `src/app/vacancies/VacanciesClient.jsx`, `api/vacancies/route.ts` | Client-side filtering of `/api/vacancies` response (category, subject, location, jobType). **No server-side search/pagination, no salary range filter UI, no saved searches, and `user`/`parent`/`student`/guests are blocked from `/vacancies` UI.** |
| **Saved Jobs** | **NOT IMPLEMENTED** | None | No bookmarking / `SavedVacancy` schema or UI. |
| **Job Alerts** | **PARTIALLY IMPLEMENTED** | `src/app/api/vacancies/route.ts` + `src/lib/email.ts` | On `POST /api/vacancies` (when `isApproved === true`), emails matching Teachers (`Teaching`) or Non-Teachers (`Non-Teaching`) via Gmail SMTP. **However:** no user opt-in/opt-out preferences, digest schedule, or `subject`/`location` targeted alert subscriptions (`sendVacancyNotificationEmail` queries unindexed broad set when matching). |
| **Applications** | **PARTIALLY IMPLEMENTED** | `VacanciesClient.jsx`, `vacancies/[id]/page.jsx`, `api/applications/route.ts`, `Application.ts` | Users can 1-click apply (`POST /api/applications` with `{ vacancyId }`) + prevent duplicate apply (unique `{ vacancyId, userId }` index). Also optional external `googleFormLink`. **No cover letter, custom screening questions, or attach-resume choice.** |
| **Application Tracking** | **PARTIALLY IMPLEMENTED** | `src/app/dashboard/page.js` ("My Applications"), `Application.ts` | Shows list of vacancies applied to (`appliedAt` timestamp). **No `status` field in `Application.ts` (`Applied`, `Viewed`, `Shortlisted`, `Interview`, `Offered`, `Rejected`)**, so candidates only see "Applied". |
| **Employer Communication** | **PARTIALLY IMPLEMENTED** | `inbox/page.jsx`, `api/messages/route.ts` | Employer can message candidate (`Teacher`/`NonTeacher`), and candidate can reply back via `replyToMessageId`. Candidates cannot message employers first about a job from the vacancy page. |

---

## 2. Recruiter / Employer Capabilities

| Capability | Status | Codebase Evidence | Concrete Findings & Gaps |
|---|---|---|---|
| **Organization Profile** | **IMPLEMENTED** | `Coaching.ts`, `School.ts`, `Consultant.ts` | Detailed institute, school, and consultant pages exist. |
| **Recruiter Account** | **PARTIALLY IMPLEMENTED** | `User.js` (`coaching`, `school`, `consultant`, `hr`, `admin`) | Single account per email; **no multi-user recruiter seats under one Institute/School organization** (e.g. Principal + HR + Coordinator sharing one School account). |
| **Publish Vacancy** | **IMPLEMENTED** | `VacanciesClient.jsx`, `POST /api/vacancies` | Captures title, company, openings, per-subject requirements, selection rounds (`writtenTest`, `teacherDemo`, `studentDemo`, `interview`), stream, exam, salary range, description, contact, Google form link. |
| **Edit Vacancy** | **IMPLEMENTED** | `src/app/vacancies/[id]/edit/page.jsx`, `PUT /api/vacancies/[id]` | Owner & Admin can edit allowed vacancy fields safely. |
| **Close / Expire Vacancy** | **NOT IMPLEMENTED** | `Vacancy.ts` has `isApproved: boolean` only | No `status` (`Open`, `Paused`, `Closed`, `Filled`) or `applicationDeadline` field; only admin `DELETE` or `isApproved: false` hides a job. |
| **Search Candidates** | **PARTIALLY IMPLEMENTED** | `/teacherspublic`, `/nonteacherspublic` | Static SSR (`○`) loads up to 1000 profiles at build time and filters client-side; fails to reflect newly registered candidates until rebuild and scales poorly. |
| **Candidate Filters** | **PARTIALLY IMPLEMENTED** | `TeachersPublicClient.jsx`, `NonTeachersClient.jsx` | Supports category, subject, exam, state, city, gender filters in browser memory; lacks experience-years range, CTC range, availability, verified-only server query. |
| **View Resumes / Applicants** | **BROKEN FOR EMPLOYERS / PARTIAL FOR ADMIN** | `dashboard/page.js:687`, `admin/vacancies/[id]/applicants/page.jsx`, `api/vacancies/[id]/applicants/route.ts` | 1. **BUG:** Non-admin employers clicking "Applicants" in `/dashboard` go to **`/jobs/${job._id}/applicants` → HTTP 404**. 2. `admin/vacancies/[id]/applicants/page.jsx` explicitly blocks anyone with `role !== 'admin'` (line 55), even though the backend API (`api/vacancies/[id]/applicants/route.ts`) allows `isOwner \|\| admin \|\| hr`! 3. Backend applicant hydration only looks up `Teacher` by email—**Non-Teacher applicants show `profile: null`**. |
| **Shortlist Candidates** | **NOT IMPLEMENTED** | `Application.ts` | No shortlist button, status transition, tags, or notes on applications. |
| **Reject Candidates** | **NOT IMPLEMENTED** | `Application.ts` | No reject action or automated rejection notification. |
| **Contact Candidates** | **PARTIALLY IMPLEMENTED** | `TeacherProfileView.jsx`, `NonTeacherProfileView.jsx`, `api/messages` | Authorized roles (`coaching`, `school`, `consultant`, `hr`, `admin`) can message from public profile or call phone/WhatsApp if visible. |
| **Interview Management** | **UI ONLY (STATIC FIELDS)** | `Vacancy.ts` (`selectionProcess`) | Vacancy creation lets employer declare rounds (Online/Offline/Not Required), **but there is zero interview scheduling, slot booking, or round tracking per applicant**. |
| **Recruitment Analytics** | **NOT IMPLEMENTED** | None | No applicant counts per vacancy on `/vacancies` cards, no view counters, conversion funnels, or time-to-hire metrics. |

---

## 3. Recruitment Intelligence & Matching

| Capability | Status | Evidence & Gap |
|---|---|---|
| **Skill Matching** | **NOT IMPLEMENTED** | No overlap scoring between `Vacancy.requirements` and `Teacher`/`NonTeacher` profiles. |
| **Subject Matching** | **NOT IMPLEMENTED** | Text-only client filter on directories; no match score or automated candidate suggestions on vacancy creation. |
| **Experience Matching** | **NOT IMPLEMENTED** | `experience` stored as inconsistent strings (`"5 years"`, `"2+"`, etc.), making numeric range matching impossible without schema normalization. |
| **Qualification Matching** | **NOT IMPLEMENTED** | No structured degree-level comparison against vacancy eligibility. |
| **Location Matching** | **NOT IMPLEMENTED** | Only manual dropdown filtering; no radius/geo-distance or automatic `preferedState` job push. |
| **Candidate Recommendations** | **NOT IMPLEMENTED** | No recommended candidates list for a posted job. |
| **Job Recommendations** | **NOT IMPLEMENTED** | No "Jobs matching your profile" section on `/dashboard` or `/vacancies`. |
