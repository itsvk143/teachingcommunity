import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

test('Stage 5.1: Notification model has 90-day TTL index and /api/notifications enforces user scoping', () => {
  assert.ok(exists('src/model/Notification.ts'));
  assert.ok(exists('src/lib/notifications.ts'));
  assert.ok(exists('src/app/api/notifications/route.ts'));

  const notifModel = read('src/model/Notification.ts');
  assert.match(notifModel, /NOTIFICATION_TTL_SECONDS = 90 \* 24 \* 60 \* 60/);
  assert.match(notifModel, /expireAfterSeconds:\s*NOTIFICATION_TTL_SECONDS/);
  assert.match(notifModel, /NotificationSchema\.index\(\{\s*userId:\s*1,\s*createdAt:\s*-1\s*\}\)/);
  assert.match(notifModel, /NotificationSchema\.index\(\{\s*userId:\s*1,\s*isRead:\s*1\s*\}\)/);

  const notifApi = read('src/app/api/notifications/route.ts');
  assert.match(notifApi, /requireAuth\(\{\s*checkSuspension:\s*true\s*\}\)/);
  assert.match(notifApi, /parsePagination\(/);
  assert.match(notifApi, /userId:\s*user\.id/);
  assert.match(notifApi, /markAll/);

  // Event triggers via Next.js after()
  assert.match(read('src/app/api/applications/route.ts'), /createNotificationSafe/);
  assert.match(read('src/app/api/applications/[id]/route.ts'), /createNotificationSafe/);
  assert.match(read('src/app/api/hometuition/[id]/enquire/route.ts'), /createNotificationSafe/);
  assert.match(read('src/app/api/discussions/[id]/reply/route.ts'), /createNotificationSafe/);

  // Header, MobileNav, and email alert preference toggle
  assert.match(read('src/components/Header.tsx'), /\/api\/notifications/);
  assert.match(read('src/components/MobileNav.jsx'), /notificationUnreadCount/);
  assert.match(read('src/app/dashboard/page.js'), /emailAlertsEnabled/);
  assert.match(read('src/app/api/user/account/route.ts'), /emailAlertsEnabled/);
});

test('Stage 5.2: Digital Library validates HTTPS URLs strictly, replaces Coming Soon, and supports bookmarks & moderation', () => {
  assert.ok(exists('src/model/LibraryResource.ts'));
  assert.ok(exists('src/lib/libraryUtils.ts'));
  assert.ok(exists('src/app/api/library/route.ts'));
  assert.ok(exists('src/app/api/library/[id]/route.ts'));
  assert.ok(exists('src/app/library/LibraryClient.jsx'));
  assert.ok(exists('src/app/admin/library/page.jsx'));

  const libraryUtils = read('src/lib/libraryUtils.ts');
  assert.match(libraryUtils, /validateLibraryResourceUrl/);
  assert.match(libraryUtils, /parsed\.protocol !== 'https:'/);
  assert.match(libraryUtils, /isDataUriOrBase64Image/);
  assert.match(libraryUtils, /serializeLibraryResource/);

  const libraryApi = read('src/app/api/library/route.ts');
  assert.match(libraryApi, /validateLibraryResourceUrl/);
  assert.match(libraryApi, /parsePagination\(/);
  assert.match(libraryApi, /serializeLibraryResource/);

  const libraryItemApi = read('src/app/api/library/[id]/route.ts');
  assert.match(libraryItemApi, /\$addToSet/);
  assert.match(libraryItemApi, /\$pull/);
  assert.match(libraryItemApi, /user\.role !== 'admin'/);

  const libraryPage = read('src/app/library/page.jsx');
  assert.doesNotMatch(libraryPage, /Coming Soon/);
  assert.match(libraryPage, /LibraryResource\.find/);

  const libraryClient = read('src/app/library/LibraryClient.jsx');
  assert.match(libraryClient, /PaginationBar/);
  assert.match(libraryClient, /itemType:\s*'resource'/);

  // Resource bookmarking wired in /api/saved and admin sidebar linked
  assert.match(read('src/app/api/saved/route.ts'), /itemType === 'resource'/);
  assert.match(read('src/app/admin/page.jsx'), /href="\/admin\/library"/);
});
