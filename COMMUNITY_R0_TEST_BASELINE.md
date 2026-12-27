# COMMUNITY REMEDIATION — R0 TEST BASELINE (`COMMUNITY_R0_TEST_BASELINE.md`)

**Baseline Commit:** `75b6cf224d83c97c53331796aea799a67abb76b4`  
**Captured At:** `2026-12-24T12:35:39Z` (pre-remediation clean baseline on `main`)

---

## 1. Automated Baseline Results

| Check | Command | Status | Observed Result |
|---|---|---|---|
| **ESLint** | `npm run lint` | **PASS** | `✔ No ESLint warnings or errors` |
| **TypeScript** | `npx tsc --noEmit` | **PASS** | Exit code `0`, zero diagnostics |
| **Production Build** | `npm run build` | **PASS** | Compiled in `3.8s`; `67/67` static routes; middleware `55.1 kB` |
| **Unit & Security Suites** | `node --test tests/security.test.mjs tests/runtime-security.test.mjs tests/stage1-regression.test.mjs` | **PASS (`16/16`)** | `16` passed, `0` failed, `0` skipped (`49.01ms`) |

---

## 2. Existing Community Test Coverage Inventory

Currently in `tests/stage1-regression.test.mjs`:
- Verifies `DISCUSSION_CATEGORIES` includes `'NEET/JEE'` and `'Parents'` while rejecting invalid categories (`400`).
- Verifies cross-role reply/vote blocking (`403`) in static/regression assertions and Stage 1 staging run (`stage1_staging_verify.mjs`).

### Critical Community Coverage Gaps to Add in C1–C4
1. **Negative Field Serialization Assertions (C1):** Recursive assertions ensuring `authorEmail`, `senderEmail`, `receiverEmail` (where unauthorized), `authorId` (where unrequested), `upvotes[]`, and `downvotes[]` are absent from `GET`, `POST`, `vote`, and SSR outputs.
2. **Payload Limits & Rate Limiting (C1):** Verify `400` / `413` for oversized `title` / `content` / `reply` and `429` after rate-limit burst.
3. **Pagination & Concurrency Tests (C2):** Multi-page cursor/page queries, `limit` cap, concurrent `Promise.all` upvotes/downvotes on same discussion & reply verifying exact counts without lost updates, and Playwright optimistic UI rollback verification on `403`/`500`.
4. **Author Edit/Delete & Moderation (C2):** Author edit/delete on own thread/reply, non-owner `403`, admin delete, suspension enforcement, and duplicate report prevention.
5. **Category Alignment, Error States & Normalized Messaging (C3):** Student <-> Teacher <-> Coaching shared academic Q&A verification; mixed-case `GET /api/messages`, `GET /api/messages/unread`, and `PATCH`/`DELETE /api/messages/[id]` checks; Playwright verification of `/discussion/[id]` `401`/`403` vs `404` states and desktop/mobile navigation.
6. **Review Validation & UI Regression (C4):** Verify School & Coaching review `PATCH` bounds (`1..5`), non-empty `comment`/`replyText`, `DELETE` count accuracy on invalid `reviewId`, generic `500` error masking, and Playwright mobile `390x844` / `360x800` checks across discussion, inbox, and review sections.
