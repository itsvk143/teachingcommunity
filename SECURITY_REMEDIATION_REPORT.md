# SECURITY_REMEDIATION_REPORT.md

**Project:** `teachingcommunity`  
**Backup Checkpoint:** Branch `backup/pre-remediation` at commit `9ac7d57`

## 1. Summary of Security Fixes Applied

### Phase 1 — Critical Security Remediation
- **Middleware (`src/middleware.ts`):** Moved ignored root `middleware.js` to `src/middleware.ts`. Protected `/admin/:path*` (admin only, excluding `/admin/login`), `/dashboard/:path*`, `/inbox/:path*`, and `/teachersadmin/:path*` + `/nonteachersadmin/:path*` (authenticated self-service on `/new` and `/[id]/edit`, admin-only on management views). Removed JWT token `console.log` and added `src/app/unauthorized/page.tsx`.
- **Admin Login (`src/app/api/admin/login/route.ts`):** Removed the forgeable static `admin-auth=true` cookie and `undefined === undefined` credential comparison. Deprecated endpoint now returns HTTP `410`; admins authenticate via NextAuth at `/admin/login`.
- **Debug Endpoint (`src/app/api/debug-env/route.ts`):** Removed after confirming zero codebase callers.
- **API Authorization & Ownership:** Added `requireAdmin`, `requireAuth`, `isOwnerOrAdmin`, `isValidObjectId`, and `pickAllowedFields` across all protected API routes (see `API_AUTHORIZATION_MATRIX.md`).
- **Additional API Security:**
  - `GET /api/vacancies?postedBy=<id>` no longer leaks unapproved vacancies unless caller is the owner or an admin.
  - `POST /api/messages` enforces `checkUserSuspension`.
  - `PUT /api/teachers/[id]` prevents non-admins from changing `email` (ownership key).
  - `GET /api/discussions/[id]` enforces the same registration & category visibility rules as `GET /api/discussions`.
  - Added `DELETE /api/vacancies/[id]` (owner/admin) and updated `src/app/dashboard/page.js` so owners no longer call `/api/vacancies/admin`.

### Phase 2 — Authentication & Role Integrity
- **NextAuth (`src/lib/auth.js`):**
  - Changed `debug: true` to `debug: process.env.NODE_ENV === "development"`.
  - Removed `allowDangerousEmailAccountLinking: true` and added `profile?.email_verified === false` rejection.
  - Changed Google `signIn` catch block to fail closed (`return false`).
  - Added missing-password guard for OAuth-only accounts in `CredentialsProvider`.
  - Enforced `isSuspended` and `suspensionEndDate` across `CredentialsProvider`, Google `signIn`, `jwt`, and `session`.
  - Normalized emails to lowercase and standardized secret to `process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET`.
- **User Model (`src/model/User.js`):** Added `'parent'` and `'student'` to `role` enum and added `required`, `lowercase: true`, `trim: true` on `email`.
- **Role Integrity:** Replaced unconditional `User.findByIdAndUpdate` in profile creation endpoints with `upgradeUserRoleSafely()` in `src/lib/security.ts`, which only upgrades `role === 'user'` to permitted profile roles (never downgrading `admin`/`hr` and never granting privileged roles).

### Phase 3 — Input Validation & Injection Protection
- **Regex Injection:** Applied `escapeRegex()` (`src/lib/security.ts`) on all `new RegExp()` queries across `teachers`, `teachers/lookup`, `non-teachers`, `coaching`, `consultants`, `schools`, and `vacancies`. Removed the full-collection `Teacher.find({})` memory scan in `teachers/lookup/route.js`.
- **Mass Assignment:** Replaced raw `body` updates with `pickAllowedFields()` allowlists across `teachers/[id]`, `non-teachers/[id]`, `consultants/[id]`, `vacancies/[id]`, `schools/[id]`, `coaching/[id]`, `parents/[id]`, `students/[id]`, `hometuition/[id]`, and creation routes.
- **Signup Validation (`src/app/api/signup/route.js`):** Added per-IP sliding-window rate limiting, JSON parsing guard, email format validation/normalization, 8–128 char password enforcement, and safe error handling.
- **Email HTML Injection (`src/lib/email.ts`):** Escaped all dynamic vacancy fields via `escapeHtml()` and stripped CR/LF from email subjects.

## 2. Automated Verification Results
- `node --test tests/security.test.mjs tests/runtime-security.test.mjs`: **10/10 passed** (static policy + runtime pure-logic unit tests).
- `node --check` on JS modules (`auth.js`, `signup/route.js`, `teachers/lookup/route.js`, `User.js`): **passed**.
- `npm ci` / `npm run lint` / `tsc --noEmit` / `npm run build`: **NOT RUN** (offline environment; `npm ci` failed with `EIDLETIMEOUT` / `ENOTCACHED`).
