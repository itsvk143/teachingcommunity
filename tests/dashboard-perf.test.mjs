import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Dashboard API: single consolidated read-only endpoint enforces auth, suspension, bounded queries, and privacy sanitization', () => {
  const api = read('src/app/api/dashboard/route.ts');
  assert.match(api, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(api, /\.limit\(50\)/);
  assert.match(api, /sanitizeTeacherDetail/);
  assert.match(api, /sanitizeNonTeacherDetail/);
  assert.match(api, /sanitizeCoachingRecord/);
  assert.match(api, /sanitizeSchoolRecord/);
  assert.match(api, /sanitizeConsultantRecord/);
  assert.match(api, /sanitizeHomeTuitionRecord/);
  assert.doesNotMatch(api, /upgradeUserRoleSafely|updateOne\(|findByIdAndUpdate\(/, 'GET /api/dashboard must remain strictly read-only');
  assert.match(api, /needsSync/);

  const syncRoute = read('src/app/api/user/sync-role/route.ts');
  assert.match(syncRoute, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(syncRoute, /upgradeUserRoleSafely/);
});

test('Dashboard UI: eliminates 10-endpoint blocking waterfall in favor of progressive non-blocking sections & skeletons', () => {
  const page = read('src/app/dashboard/page.js');
  assert.doesNotMatch(page, /Loading your dashboard\.\.\./);
  assert.match(page, /\/api\/dashboard\?section=profiles/);
  assert.match(page, /\/api\/dashboard\?section=activity/);
  assert.match(page, /profilesLoading/);
  assert.match(page, /activityLoading/);
  assert.match(page, /profiles-skeleton/);
  assert.match(page, /activity-skeleton/);
  assert.match(page, /Retry Profiles/);
  assert.match(page, /Retry Activity/);
});

test('Navigation unread count: Header passes unreadCount to MobileNav to prevent duplicate /api/messages/unread fetches', () => {
  const header = read('src/components/Header.tsx');
  const mobile = read('src/components/MobileNav.jsx');
  assert.match(header, /<MobileNav unreadCount=\{unreadCount\}/);
  assert.match(mobile, /propUnreadCount/);
});
