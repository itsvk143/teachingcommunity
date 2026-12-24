# TeachingCommunity — Education Marketplace Gap Analysis

This audit evaluates TeachingCommunity against the four marketplace pillars required for India's unified education ecosystem: **Tutor Marketplace**, **Education Directory**, **Professional Services**, and **Learning Ecosystem**.

---

## 1. Tutor Marketplace Gap Analysis (`/hometuition`, `/parents`, `/students`)

**Critical Architectural Observation:** The current Home Tuition module is **demand-side only** (Students & Parents post tuition requirements). There is **no Tutor profile, tutor onboarding flow, tutor verification, tutor search directory, or tutor matching system**. Live count on `https://teachingcommunity.vercel.app/api/hometuition` is **`0` posts** (also impacted by `HomeTuitionSchema`'s 30-day TTL index).

| Workflow | Status | Evidence | Specific Gap |
|---|---|---|---|
| **Tutor Discovery** | **NOT IMPLEMENTED** | `src/app/hometuition/page.jsx`, `parents/page.jsx`, `students/page.jsx` | `/hometuition` only lists `HomeTuition` *requirements* posted by Parents/Students. Tutors cannot list themselves with hourly/monthly rates, subjects, or availability. |
| **Subject-wise Search** | **PARTIALLY IMPLEMENTED** | `hometuition/page.jsx` (`GET /api/hometuition`) | Client-side filtering exists for requirements; missing for tutor profiles. |
| **Class-wise Search** | **PARTIALLY IMPLEMENTED** | `HomeTuition.ts` (`classGrade`) | Filterable on tuition requirement cards; `classGrade` is free-text on some forms. |
| **Board-wise Search** | **NOT IMPLEMENTED** | `HomeTuition.ts`, `StudentProfile.ts`, `School.ts` | `School.ts` has `board` (`CBSE`, `ICSE`, etc.), **but `HomeTuition.ts` and `Teacher.ts` have NO `board` field** (cannot search tutors/requirements by CBSE/ICSE/IB/State Board). |
| **Location-wise Search** | **PARTIALLY IMPLEMENTED** | `HomeTuition.ts` (`location`, `city`, `state`) | City/state/text filtering exists on requirements, without pincode, locality radius, or lat/lng proximity search. |
| **Online Tuition** | **PARTIALLY IMPLEMENTED** | `HomeTuition.ts` (`mode`: `'Online' \| 'Offline'`) | Field option exists on requirement form; no online classroom links, scheduling, or live demo booking. |
| **Offline / Home / Group / 1-to-1** | **PARTIALLY IMPLEMENTED** | `HomeTuition.ts` (`mode`, `tuitionType`: `'One-to-One' \| 'Group'`) | Filter/capture metadata exists on `HomeTuition` posts only; zero session management. |
| **Tutor Availability** | **NOT IMPLEMENTED** | None | `Teacher.ts` and `User.js` have no availability slots, "Open for Home Tuition" flag, or hourly/monthly fees. |
| **Parent Requirements** | **IMPLEMENTED (WITH TTL RISK)** | `src/app/hometuition/new/page.jsx`, `parents/dashboard/page.jsx` | Parents/students with an existing profile can post/edit/delete tuition needs (`budget`, `subject`, `classGrade`, `mode`, `tutorGenderPreference`). Auto-deletes after 30 days (`expireAfterSeconds: 2592000`) with **no renewal reminder or archive**. |
| **Tutor Enquiries / Responses** | **UI EXPOSURE ONLY (PHONE DISPLAY)** | `src/app/hometuition/[id]/page.jsx` | No "Apply to Teach" or structured enquiry button; relies purely on exposing the poster's raw `contact` phone number publicly! |
| **Tutor Matching** | **NOT IMPLEMENTED** | None | Zero automated matching or notification to local teachers when a parent posts a requirement. |

---

## 2. Education Directory Gap Analysis

| Entity Type | Status | Evidence | Specific Gap |
|---|---|---|---|
| **Schools** | **IMPLEMENTED (THIN DATA)** | `School.ts`, `/schools`, `SchoolProfileView.jsx` | Rich schema (`301` lines: board, facilities, admissions, safety, fees, principal message, reviews). Only **1** school live on `teachingcommunity.vercel.app`; search page statically prerendered (`○`). |
| **Coaching Institutes** | **IMPLEMENTED** | `Coaching.ts`, `/coaching`, `CoachingProfileView.jsx` | Rich schema (`323` lines: courses, fees, faculty, top results, facilities, reviews). **15** institutes live; broken Drive `/view` image & review count update bug. |
| **Colleges / Universities** | **NOT IMPLEMENTED** | None | No College/University schema, accreditation (NAAC/NIRF), degrees, placements, or directory page. |
| **Online Education Providers / EdTech Companies** | **NOT IMPLEMENTED** | None | Coaching schema mentions `Online / Hybrid` mode, but no dedicated EdTech/course-marketplace profile or SaaS category. |
| **Educational Publishers** | **NOT IMPLEMENTED** | None | Absent from models, registration, and directories. |
| **Educational Consultants** | **PARTIALLY IMPLEMENTED** | `Consultant.ts`, `/consultants`, `ConsultantProfileView.jsx` | Exists with **2** live profiles, but limited strictly to recruitment/brand basics (`brand_name`, `consultation_fee`, contact, address) — lacks education/study-abroad/career/accreditation service tags. |
| **Training Organizations** | **NOT IMPLEMENTED** | None | No teacher-training / skill-certification institute category. |

---

## 3. Professional Services Marketplace Gap Analysis

| Role / Service | Status | Evidence & Gap |
|---|---|---|
| **Academic Coordinators** | **PARTIALLY IMPLEMENTED** | Covered partially by `Teacher.designation` (`HOD`, `BRANCH HEAD`, `CITY HEAD`, `STATE HEAD`, `CLUSTER HEAD`), not as bookable/freelance service providers. |
| **Curriculum Developers / Content Writers / Question Creators** | **NOT IMPLEMENTED** | Not represented in `Teacher`, `NonTeacher`, or `Consultant` service catalogs, nor can institutes post freelance/contract content gigs beyond generic `Contract`/`Per Class` vacancies. |
| **Subject Experts / Academic Counsellors / Trainers / Educational Authors** | **NOT IMPLEMENTED** | Zero dedicated service profiles, deliverable catalogs, sample work uploads, or booking/escrow/enquiry flows. |

---

## 4. Learning Ecosystem Gap Analysis (`/library`, Events, Courses)

| Capability | Status | Evidence (`src/app/library/page.jsx`) | Concrete Gap |
|---|---|---|---|
| **Notes / E-books / Study Materials / Question Banks** | **UI ONLY** | `src/app/library/page.jsx:14-89` | Page shows `"Digital Library"` + `"Coming Soon"`. `NEET`, `JEE MAINS`, `JEE ADVANCE` buttons redirect to an external third-party site (`https://cvksir.in/...`). `CBSE 10`, `CBSE 12`, `OLYMPIAD`, `IMPORTANT BOOKS`, `PYQ`, `FIITJEE`, `RESONANCE`, `AAKASH`, `NARAYANA`, `ALLEN` buttons have **no handlers (`<button>` does nothing)**. |
| **Material Upload** | **EXTERNAL GOOGLE FORM** | `src/app/library/page.jsx` | `"Contribute Material"` links off-site to `docs.google.com/forms/...`; zero MongoDB model, API, or file storage for materials. |
| **Material Download & Search/Filters** | **NOT IMPLEMENTED** | None | No Library model, search API, board/exam filters, previewer, or download counter. |
| **Contributor Profiles & Attribution** | **NOT IMPLEMENTED** | None | Cannot link uploaded notes/books back to Teacher/Author profiles. |
| **Video Lectures / Courses** | **NOT IMPLEMENTED** | `Teacher.ts` (`teachingVideoLink`), `Coaching.ts` (`videos`, `courses_offered`) | Only static external URLs/tags on profiles; no hosted LMS courses, syllabus, enrollments, or progress tracking. |
| **Webinars / Workshops / Professional Development** | **NOT IMPLEMENTED** | None | No event scheduling, registrations, attendance certificates, or PD tracking for teachers. |
