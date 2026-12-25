import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function loadTsModule(relPath) {
  const source = read(relPath);
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const {
  DISCUSSION_CATEGORIES,
  SHARED_ACADEMIC_CATEGORIES,
  getAllowedDiscussionCategories,
  canRoleAccessDiscussionCategory,
  isValidDiscussionCategory,
  getCategoryDisplayLabel,
} = loadTsModule('src/lib/discussionCategories.ts');

test('C3.1: Shared academic categories unite teacher, student, coaching, school & parent roles while keeping legacy IDs valid', () => {
  for (const shared of ['General', 'NEET', 'JEE', 'NEET/JEE', 'SSC', 'FOUNDATION', 'BOARD', 'PSC', 'BANKING']) {
    assert.equal(SHARED_ACADEMIC_CATEGORIES.includes(shared), true);
    for (const role of ['teacher', 'student', 'coaching', 'school', 'parent']) {
      assert.equal(
        canRoleAccessDiscussionCategory(role, shared),
        true,
        `${role} must be able to access shared academic category ${shared}`
      );
    }
  }

  // Legacy values preserved in enum
  assert.equal(isValidDiscussionCategory('OTHER'), true);
  assert.equal(isValidDiscussionCategory('Other'), true);
  assert.equal(isValidDiscussionCategory('InvalidCat'), false);

  // Role-specific lounges remain scoped
  assert.equal(canRoleAccessDiscussionCategory('teacher', 'Parents'), false);
  assert.equal(canRoleAccessDiscussionCategory('parent', 'Teacher'), false);
  assert.equal(canRoleAccessDiscussionCategory('user', 'General'), false);
  assert.equal(getAllowedDiscussionCategories(undefined).length, 0);
  assert.equal(getAllowedDiscussionCategories('admin').length, DISCUSSION_CATEGORIES.length);
  assert.equal(getCategoryDisplayLabel('FOUNDATION'), 'Foundation');
});

test('C3.2: Approach B SEO removes /discussion from sitemap and disallows /discussion/ in robots + layout noindex', () => {
  const sitemap = read('src/app/sitemap.ts');
  assert.doesNotMatch(sitemap, /['"]\/discussion['"]/, 'sitemap must not advertise /discussion publicly');

  const robots = read('src/app/robots.ts');
  assert.match(robots, /\/discussion\//, 'robots must disallow /discussion/');

  const layout = read('src/app/discussion/layout.tsx');
  assert.match(layout, /index:\s*false/);
  assert.match(layout, /follow:\s*false/);
});

test('C3.3 & C3.4: Discussion detail differentiates 401/403/404/retry states and client handles filter failures', () => {
  const detailPage = read('src/app/discussion/[id]/page.jsx');
  assert.match(detailPage, /errorStatus === 401/);
  assert.match(detailPage, /errorStatus === 403/);
  assert.match(detailPage, /Sign In Required/);
  assert.match(detailPage, /Access Restricted/);
  assert.match(detailPage, /Discussion Not Found/);

  const discClient = read('src/app/discussion/DiscussionClient.jsx');
  assert.match(discClient, /fetchError/);
  assert.match(discClient, /Retry/);
});

test('C3.5 & C3.6: Messages normalize emails and suspend checks, and Header/MobileNav expose Library & gated Discussion', () => {
  const msgMain = read('src/app/api/messages/route.ts');
  const msgId = read('src/app/api/messages/[id]/route.ts');
  const msgUnread = read('src/app/api/messages/unread/route.ts');

  assert.match(msgMain, /toLowerCase\(\)/);
  assert.match(msgMain, /checkUserSuspension/);
  assert.match(msgId, /toLowerCase\(\)/);
  assert.match(msgId, /checkUserSuspension/);
  assert.match(msgUnread, /toLowerCase\(\)/);

  const header = read('src/components/Header.tsx');
  assert.match(header, /href="\/library"/);
  assert.match(header, /href="\/discussion"/);
  assert.match(header, /canAccessDiscussion/);

  const mobileNav = read('src/components/MobileNav.jsx');
  assert.match(mobileNav, /href="\/discussion"/);

  const nav = read('src/components/Nav.jsx');
  assert.match(nav, /\/library/);
});
