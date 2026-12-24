# TeachingCommunity — UI/UX & Responsiveness Audit

**Inspection Method:**
1. Source inspection of layouts, navigation (`Header.tsx`, `MobileNav.jsx`, `Nav.jsx`), homepage sections, forms, modals, and admin drawer.
2. Live read-only Playwright inspection on `https://teachingcommunity.vercel.app/` across **5 viewports** (`1440×900`, `1280×800`, `768×1024`, `390×844`, `360×800`) and **19 routes**.

---

## 1. Live Multi-Viewport Responsive Results

Tested routes per viewport: `/`, `/teacherspublic`, `/vacancies`, `/coaching`, `/schools`, `/hometuition`, `/contact`, `/login`, `/register` (45 total viewport checks) + 19 desktop route checks:

| Viewport | Size | Horizontal Overflow (`overflowX`) | Broken Images Found | Navigation Behavior |
|---|---|---|---|---|
| Desktop | `1440 × 900` | **0 / 19** (`scrollWidth === 1440`) | `/teacherspublic` (2), `/coaching` (1) | Full top bar + 9-link sub-nav (`Nav.jsx`) |
| Laptop | `1280 × 800` | **0 / 9** (`scrollWidth === 1280`) | `/teacherspublic` (2), `/coaching` (1) | Clean fit |
| Tablet | `768 × 1024` | **0 / 9** (`scrollWidth === 768`) | `/teacherspublic` (2), `/coaching` (1) | Switches cleanly to responsive mobile header (`md`/`xl`) |
| Mobile | `390 × 844` | **0 / 9** (`scrollWidth === 390`) | `/teacherspublic` (2), `/coaching` (1) | Hamburger sheet drawer (`MobileNav.jsx`) + Admin mobile menu toggle |
| Small Mobile | `360 × 800` | **0 / 9** (`scrollWidth === 360`) | `/teacherspublic` (2), `/coaching` (1) | No horizontal clipping or viewport blowout |

---

## 2. Specific UI/UX, Accessibility & Functional Polish Issues

### High Impact UX Defects
1. **Dead Navigation Links:**
   - `src/app/dashboard/page.js:687` → Employer "Applicants" button routes to `/jobs/${job._id}/applicants` (**404**).
   - `src/components/TeacherDetail.jsx:204` → `"← Back to Teacher List"` links to `/teacher` (**404**; actual page is `/teacherspublic`).
2. **Broken Live Images & Unconverted Drive Links:**
   - `https://teachingcommunity.vercel.app/teacherspublic` renders `img src="Hhh"` and `img src="Physics terminal"` causing HTTP **404** console errors (`TeacherAvatar.jsx` displays `<img>` before falling back on `onError`, so broken 404 requests fire on every page view).
   - `https://teachingcommunity.vercel.app/coaching` renders a raw Google Drive share URL (`drive.google.com/file/d/.../view`) inside `<img>`, failing to load (`Coaching` list cards don't apply `getDirectImageUrl` conversion helper like `NonTeacherProfileView` does).
3. **Discovered Empty / Misleading Navigation Destinations:**
   - `/students` & `/parents` public nav links show `HomeTuition` posts (which currently has **0 live posts**) rather than Student/Parent directories or clear onboarding guidance, and `/students` exhibited `5.47s` cold load time in Playwright.
   - `/library` displays "Coming Soon", 9 non-functional category `<button>` elements (no `onClick`, no `disabled` attribute, look clickable!), and off-site redirects to `cvksir.in` and Google Forms.
   - `/contact` submits a fake form (`setTimeout` + browser `alert()`) without sending anything.
4. **Top Navigation Discovery Gap (`Nav.jsx`):**
   - Top sub-nav lists 9 items (`VACANCY`, `HOME TUITION`, `SCHOOL`, `INSTITUTE`, `TEACHER`, `NON TEACHER`, `CONSULTANT`, `STUDENTS`, `PARENTS`), omitting `DISCUSSION` and `LIBRARY` (only discoverable via small hero pills in `HeroSection.tsx` or footer).

### Accessibility & SEO UI Issues
5. **Missing `<h1>` on Gated `/vacancies` & `/discussion` (`h1Count: 0`):**
   - When unauthenticated or `role === 'user'`, both pages render an access-denied card using `<h2>` (`Job Vacancies Restricted` / `Discussion Forum Restricted`) with **no `<h1>` element on the page**, breaking heading hierarchy for screen readers and SEO crawlers.
6. **Duplicate `"| Teaching Community"` Title Suffix:**
   - `layout.tsx` sets `title.template = "%s | Teaching Community"`, while 7 child pages manually include `"| Teaching Community"` in their `metadata.title`, rendering `"Job Vacancies | Teaching Community | Teaching Community"`, etc.
7. **Browser `alert()` / `confirm()` Dialogs Throughout:**
   - Profile forms, inbox, admin delete actions, discussion moderation, and `/contact` rely heavily on blocking native `window.alert()` and `window.confirm()` instead of inline toast/dialog feedback.
8. **Silent Error on `/login` (`src/app/(auth)/login/page.js`):**
   - No styled error alert banner when wrong email/password or suspended account rejects credentials cleanly inside the form.
9. **Component Duplication:**
   - 7 separate multi-hundred-line forms (`teachersadmin/new`, `nonteachersadmin/new`, `coaching/register`, `schools/register`, `consultants/register`, `parents/register`, `students/register`) + duplicate edit pages repeat state/location dropdown logic (`indianCities.js` vs `src/utils/indianCities.js` still co-exist alongside `src/utils/locations.js`) and repeat `ensureAbsoluteUrl` / `getDirectImageUrl` helpers across views.
   - **Performance Observation:** `/teacherspublic`, `/nonteacherspublic`, `/coaching`, `/schools` fetch up to 1,000 records in build-time static RSCs (`○`), shipping large client filter payloads rather than paginated server queries.
