# API_AUTHORIZATION_MATRIX.md

| Endpoint | Methods | Auth Requirement | Ownership / Role Rule | Input / Injection Guards |
|---|---|---|---|---|
| `/api/admin/login` | `POST` | Deprecated (`410 Gone`) | Legacy cookie bypass removed; use NextAuth | N/A |
| `/api/admin/stats` | `GET` | Session (`admin`) | `requireAdmin()` | None |
| `/api/admin/messages` | `GET` | Session (`admin`) | `role === 'admin'` (`403`) | None |
| `/api/admin/messages/[id]` | `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId(id)` |
| `/api/admin/users/[userId]/suspend` | `POST` | Session (`admin`) | `role === 'admin'` (`403`) | `isValidObjectId(userId)`, duration enum |
| `/api/teachers` | `GET` | Public | Public directory | `escapeRegex(email)`, `parsePagination` |
| `/api/teachers` | `POST` | Session + not suspended | `requireAuth({ checkSuspension: true })`; `upgradeUserRoleSafely` | Allowlist fields, normalized email |
| `/api/teachers/[id]` | `GET` | Public | Public profile | `isValidObjectId(id)` |
| `/api/teachers/[id]` | `PUT` | Session + not suspended | `isOwnerOrAdmin` (email or admin) | Allowlist (`isVerified`/`email` admin-only), `isValidObjectId` |
| `/api/teachers/[id]` | `DELETE` | Session | `isOwnerOrAdmin` (email or admin) | `isValidObjectId(id)` |
| `/api/teachers/reorder` | `POST` | Session (`admin`) | `requireAdmin()` | `orderedIds` non-empty array of ObjectIds |
| `/api/teachers/lookup` | `GET` | Public | Public ID lookup (for coaching forms) | Length <= 64, `escapeRegex`, no full scan |
| `/api/non-teachers` | `GET` | Public | Public directory | `escapeRegex(email)`, `parsePagination` |
| `/api/non-teachers` | `POST` | Session + not suspended | `requireAuth({ checkSuspension: true })`; `upgradeUserRoleSafely` | Allowlist fields |
| `/api/non-teachers/[id]` | `GET` | Public | Public profile | `isValidObjectId(id)` |
| `/api/non-teachers/[id]` | `PUT`, `DELETE` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (email or admin) | `isValidObjectId(id)`, allowlist (`isVerified`/`email` admin-only) |
| `/api/coaching` | `GET` | Public | Public directory | `escapeRegex(email)`, `isValidObjectId(ownerId)` |
| `/api/coaching` | `POST` | Session + not suspended | `requireAuth({ checkSuspension: true })`; `upgradeUserRoleSafely` | Allowlist fields |
| `/api/coaching/[id]` | `GET` | Public | Public profile | `isValidObjectId(id)` |
| `/api/coaching/[id]` | `PUT` | Session + not suspended | `isOwnerOrAdmin` (`owner_user_id`/`email` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/coaching/admin` | `GET`, `PATCH`, `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId(id)`, `parsePagination` |
| `/api/consultants` | `GET` | Public | Public directory | `escapeRegex(email)`, `isValidObjectId(ownerId)` |
| `/api/consultants` | `POST` | Session + not suspended | `requireAuth({ checkSuspension: true })`; `upgradeUserRoleSafely` | Allowlist fields |
| `/api/consultants/[id]` | `GET` | Public | Public profile | `isValidObjectId(id)` |
| `/api/consultants/[id]` | `PUT` | Session + not suspended | `isOwnerOrAdmin` (`owner_user_id`/`email` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/consultants/admin` | `GET`, `PATCH`, `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId(id)`, `parsePagination` |
| `/api/schools` | `GET` | Public | Public directory | `escapeRegex`, `parsePagination` |
| `/api/schools` | `POST` | Session + not suspended | `requireAuth({ checkSuspension: true })`; `upgradeUserRoleSafely` | Allowlist fields |
| `/api/schools/[id]` | `GET` | Public | Public profile | `isValidObjectId(id)` |
| `/api/schools/[id]` | `PUT`, `DELETE` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (`owner_user_id`/`email` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/vacancies` | `GET` | Public (approved); Owner/Admin (unapproved) | `postedBy` unapproved requires matching owner or admin | `escapeRegex` |
| `/api/vacancies` | `POST` | Session + not suspended | Authorized roles/profile owners (`coaching`, `school`, `consultant`, `admin`, `hr`) | Allowlist fields, `escapeRegex` for emails |
| `/api/vacancies/[id]` | `GET` | Public | Public listing | `isValidObjectId(id)` |
| `/api/vacancies/[id]` | `PUT`, `DELETE` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (`postedBy` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/vacancies/admin` | `GET`, `PATCH`, `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId` on `id` / `ids` |
| `/api/vacancies/[id]/applicants` | `GET` | Session | Vacancy owner (`postedBy`) or `admin`/`hr` | `isValidObjectId(vacancyId)` |
| `/api/applications` | `GET`, `POST` | Session | Own applications (`user.id`) | `isValidObjectId(vacancyId)` |
| `/api/parents` | `GET` | Session | Email lookup: `isOwnerOrAdmin`; list: `admin` only | Normalized email, `parsePagination` |
| `/api/parents` | `POST` | Session + not suspended | `requireAuth`; `upgradeUserRoleSafely('parent')` | Allowlist fields |
| `/api/parents/[id]` | `GET`, `PUT` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (`userEmail` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/students` | `GET` | Session | Email lookup: `isOwnerOrAdmin`; list: `admin` only | Normalized email, `parsePagination` |
| `/api/students` | `POST` | Session + not suspended | `requireAuth`; `upgradeUserRoleSafely('student')` | Allowlist fields |
| `/api/students/[id]` | `GET`, `PUT` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (`userEmail` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/hometuition` | `GET` | Public | Public listings | Query filters |
| `/api/hometuition` | `POST` | Session + not suspended | Must own at least one profile | Allowlist fields |
| `/api/hometuition/[id]` | `GET` | Public | Public listing | `isValidObjectId(id)` |
| `/api/hometuition/[id]` | `PUT`, `DELETE` | Session (+ suspension on PUT) | `isOwnerOrAdmin` (`userEmail` or admin) | `isValidObjectId(id)`, allowlist |
| `/api/messages` | `GET` | Session | Own inbox (`receiverEmail === session.user.email`) | None |
| `/api/messages` | `POST` | Session + not suspended | Authorized profile/role OR reply to received message | `checkUserSuspension` |
| `/api/messages/[id]` | `PATCH`, `DELETE` | Session | Recipient (`receiverEmail === session.user.email`) | `isValidObjectId(id)` |
| `/api/messages/unread` | `GET` | Session (returns `0` if anon) | Own unread count | None |
| `/api/discussions` | `GET`, `POST` | Session + registered role | Registered non-`user` role; category-scoped; suspension check | None |
| `/api/discussions/[id]` | `GET` | Session + registered role | Registered non-`user` role; category-scoped | `isValidObjectId(id)` |
| `/api/discussions/[id]` | `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId(id)` |
| `/api/discussions/[id]/reply` | `POST` | Session + not suspended | Suspension check | `isValidObjectId(id)` |
| `/api/discussions/[id]/reply/[replyId]` | `DELETE` | Session (`admin`) | `requireAdmin()` | `isValidObjectId(id)` & `replyId` |
| `/api/discussions/[id]/vote` | `POST` | Session + not suspended | Suspension check | `isValidObjectId(id)` |
| `/api/discussions/[id]/reply/[replyId]/vote` | `POST` | Session + not suspended | Suspension check | `isValidObjectId(id)` & `replyId` |
| `/api/user/sync-role` | `POST` | Session | Only upgrades `role === 'user'` | `upgradeUserRoleSafely` |
| `/api/user/can-message` | `GET` | Session | Own messaging capability check | None |
| `/api/signup` | `POST` | Public | Self-registration (`role: 'user'`) | Rate limit, email/password validation |
